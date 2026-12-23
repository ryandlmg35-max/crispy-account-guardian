import {
  buildReleaseEntry,
  isCheatReleaseGame,
  releaseObjectPath,
  sanitizeReleaseEntry,
  sanitizeReleaseVersion,
  type CheatReleaseEntry,
  type CheatReleases,
  type CheatReleaseGame,
  type ReleaseUpload,
} from "./cheat-releases-model";
import { privateDownloadsBucket } from "./download-gate.server";

const RELEASES_OBJECT = "cheat-releases.json";
const CACHE_TTL_MS = 10_000;

type CacheState = { value: CheatReleases; at: number };
let cache: CacheState | null = null;
let inflight: Promise<CheatReleases> | null = null;

function storageConfig(): { bucket: string; supabaseUrl: string; serviceKey: string } | null {
  const bucket = privateDownloadsBucket();
  const supabaseUrl = process.env["SUPABASE_URL"]?.trim().replace(/\/+$/, "") ?? "";
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ?? "";
  if (!bucket || !supabaseUrl || !serviceKey) return null;
  return { bucket, supabaseUrl, serviceKey };
}

function storageObjectUrl(baseUrl: string, bucket: string, objectPath: string): string {
  const encodedPath = objectPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;
}

async function readReleasesFromStorage(): Promise<CheatReleases> {
  const config = storageConfig();
  if (!config) return {};
  try {
    const response = await fetch(
      storageObjectUrl(config.supabaseUrl, config.bucket, RELEASES_OBJECT),
      {
        headers: {
          Authorization: `Bearer ${config.serviceKey}`,
          apikey: config.serviceKey,
          Accept: "application/json",
        },
        cache: "no-store",
      },
    );
    if (!response.ok) return {};
    const parsed = (await response.json()) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const releases: CheatReleases = {};
    for (const [game, raw] of Object.entries(parsed as Record<string, unknown>)) {
      if (!isCheatReleaseGame(game)) continue;
      const entry = sanitizeReleaseEntry(raw);
      if (entry) releases[game] = entry;
    }
    return releases;
  } catch {
    return {};
  }
}

/** Lê os builds publicados pelo painel (objeto JSON no bucket privado). Sem bucket: padrão do código. */
export async function getCheatReleases({
  fresh = false,
}: { fresh?: boolean } = {}): Promise<CheatReleases> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.value;
  if (!fresh && inflight) return inflight;
  const load = readReleasesFromStorage()
    .then((value) => {
      cache = { value, at: Date.now() };
      return value;
    })
    .finally(() => {
      inflight = null;
    });
  inflight = load;
  return load;
}

export function invalidateCheatReleasesCache(): void {
  cache = null;
  inflight = null;
}

async function writeReleasesToStorage(releases: CheatReleases): Promise<boolean> {
  const config = storageConfig();
  if (!config) return false;
  try {
    const response = await fetch(
      storageObjectUrl(config.supabaseUrl, config.bucket, RELEASES_OBJECT),
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.serviceKey}`,
          apikey: config.serviceKey,
          "Content-Type": "application/json",
          "x-upsert": "true",
        },
        body: JSON.stringify(releases),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}

export type PrepareUploadResult =
  | { ok: true; bucket: string; path: string; token: string }
  | { ok: false; message: string };

/**
 * Cria a URL assinada de upload direto para o bucket privado. O navegador do admin envia
 * o arquivo direto para o Storage, sem passar pelo servidor do site.
 */
export async function createCheatReleaseUpload(input: {
  game: string;
  version: string;
  fileName: string;
  sha256: string;
}): Promise<PrepareUploadResult> {
  if (!isCheatReleaseGame(input.game)) return { ok: false, message: "Jogo inválido." };
  const version = sanitizeReleaseVersion(input.version);
  if (!version) return { ok: false, message: "Versão inválida." };
  const sha = input.sha256.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sha)) return { ok: false, message: "SHA-256 inválido." };
  const config = storageConfig();
  if (!config) {
    return {
      ok: false,
      message:
        "Bucket privado não configurado (PRIVATE_DOWNLOADS_BUCKET / SUPABASE_SERVICE_ROLE_KEY).",
    };
  }
  const path = releaseObjectPath(input.game, version, sha, input.fileName);
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.storage
      .from(config.bucket)
      .createSignedUploadUrl(path, { upsert: true });
    if (error || !data?.token) {
      console.error("[cheat-release] createSignedUploadUrl failed", error?.message ?? "no_token");
      return { ok: false, message: "Não foi possível preparar o upload agora." };
    }
    return { ok: true, bucket: config.bucket, path, token: data.token };
  } catch (error) {
    console.error("[cheat-release] upload prepare error", error);
    return { ok: false, message: "Não foi possível preparar o upload agora." };
  }
}

export type PublishReleaseResult =
  | { ok: true; game: CheatReleaseGame; entry: CheatReleaseEntry }
  | { ok: false; message: string };

export async function publishCheatRelease(input: {
  game: string;
  version: string;
  uploads: ReleaseUpload[];
}): Promise<PublishReleaseResult> {
  if (!isCheatReleaseGame(input.game)) return { ok: false, message: "Jogo inválido." };
  const config = storageConfig();
  if (!config) {
    return { ok: false, message: "Bucket privado não configurado para publicar builds." };
  }
  const current = await getCheatReleases({ fresh: true });
  const built = buildReleaseEntry(
    input.game,
    input.version,
    input.uploads,
    current[input.game] ?? null,
  );
  if (!built.ok) return built;
  const next: CheatReleases = { ...current, [input.game]: built.entry };
  const saved = await writeReleasesToStorage(next);
  if (!saved) {
    return { ok: false, message: "Não foi possível salvar o manifesto do build no Storage." };
  }
  cache = { value: next, at: Date.now() };
  return { ok: true, game: input.game, entry: built.entry };
}

export async function resetCheatRelease(game: string): Promise<{ ok: boolean; message?: string }> {
  if (!isCheatReleaseGame(game)) return { ok: false, message: "Jogo inválido." };
  const config = storageConfig();
  if (!config) return { ok: false, message: "Bucket privado não configurado." };
  const current = await getCheatReleases({ fresh: true });
  if (!current[game]) return { ok: true };
  const next: CheatReleases = { ...current };
  delete next[game];
  const saved = await writeReleasesToStorage(next);
  if (!saved) return { ok: false, message: "Não foi possível atualizar o manifesto no Storage." };
  cache = { value: next, at: Date.now() };
  return { ok: true };
}
