import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

import type { CheatReleaseEntry, CheatReleases } from "@/lib/cheat-releases-model";
import { signedDownloadUrl } from "@/lib/download-gate.server";
import { authProductForProduct, LAUNCHER_PROTOCOL, type AuthProduct } from "@/lib/games";
import { isAllAccessUsername } from "@/lib/panel-access";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const TICKET_TTL_SECONDS = 5 * 60;
// Cheat CS2 externo (Crispy.exe, opcao padrao) servido pelo proprio site.
const DEFAULT_CS2_CHEAT_URL = "/downloads/Crispy.exe";
const DEFAULT_CS2_CHEAT_SHA256 = "1252cd2d4cbe001321d745f6fa3afe56390de76d931bbf2015eaa628e6f38e54";
const DEFAULT_CS2_CHEAT_VERSION = "1.0";
// Deadstar: segunda opcao de cheat do CS2 (loader + injetor + DLL servidos pelo site).
const DEFAULT_CS2_DEADSTAR_VERSION = "2.0";
const DEFAULT_CS2_DEADSTAR_LOADER_URL =
  "/downloads/updates/cs2/2.0/480dee8681-DeadstarLoader.exe";
const DEFAULT_CS2_DEADSTAR_LOADER_SHA256 =
  "480dee8681abddde8327c599f64a682d9ceaaa40242a7545593cceb918c5df6e";
const DEFAULT_CS2_DEADSTAR_INJECTOR_URL = "/downloads/updates/cs2/2.0/d2307c6011-cs2.exe";
const DEFAULT_CS2_DEADSTAR_INJECTOR_SHA256 =
  "d2307c60111c4f138ff43883c3e81a151127edc05c6bc81f2328b8277b5bcdfd";
const DEFAULT_CS2_DEADSTAR_DLL_URL =
  "/downloads/updates/cs2/2.0/1e09beb224-ds-cs-internal-dll.dll";
const DEFAULT_CS2_DEADSTAR_DLL_SHA256 =
  "1e09beb2244ec3c0f75f19000c35a60af7c90e61600f06dadb0de4101693f435";
// Cheat do BloodStrike (build nokey, sem login/key; abre como admin e aguarda o jogo).
const DEFAULT_BLOODSTRIKE_CHEAT_URL = "/downloads/bloodstrike/BloodStrikePro_nokey.exe";
const DEFAULT_BLOODSTRIKE_CHEAT_SHA256 =
  "b883b7c66bd4e0012ba546670e2da704b5d7c9d2003432b69a2498b367d76bf3";
const DEFAULT_BLOODSTRIKE_CHEAT_VERSION = "1.2";
// Cheat do Valorant: executável com a key predefinida (o site controla pelo VAL- da conta).
const DEFAULT_VALORANT_CHEAT_URL = "/downloads/valorant/valorant_patched.exe";
const DEFAULT_VALORANT_CHEAT_SHA256 =
  "e2b61bfea31d01f63de80b465d1134b8b013f77ddba516a0f070d5e3d6a96a10";
const DEFAULT_VALORANT_CHEAT_VERSION = "1.0";
// Pacote R6 (~126 MB) hospedado no Dropbox; o link direto usa dl=1. Pode ser sobrescrito por
// R6_PACKAGE_URL se o arquivo for movido para outro host.
const DEFAULT_PACKAGE_URL =
  "https://www.dropbox.com/scl/fi/mnjk9f88fgimfgdeah0bn/rcsr6.zip?rlkey=65pt09ekn696j4twoqcp5s1j2&dl=1";
const DEFAULT_PACKAGE_SHA256 = "e0aa6716a97efed3b4a088b4a165f6cb4511de9c82d561efe9a4dc49f04fa388";
const DEFAULT_PACKAGE_VERSION = "1.0";
const DEFAULT_BYPASS_URL = "/downloads/CrispyR6Bypass.exe";
// Hash do build v1.0 compilado por launcher/build.ps1. Atualize (ou defina R6_BYPASS_SHA256)
// quando o bypass for recompilado para forçar a troca nos clientes.
const DEFAULT_BYPASS_SHA256 = "186c740c5e9fb8510cd3a8598ae1fb3dfac256be3ecbc47db8e1da8f2f6f004c";
// Cheat externo do Fortnite (driver KM mapeado via KDU + DLL + loader + offsets).
// Os arquivos ficam em public/downloads/fortnite; podem ser sobrescritos por FORTNITE_* no ambiente.
const DEFAULT_FORTNITE_DRIVER_URL = "/downloads/fortnite/fortnite-driver.sys";
const DEFAULT_FORTNITE_DRIVER_SHA256 =
  "54079fe3334b1a4e358d66497bd6a37093a91ec65abb79c4a9c445242a0c4862";
const DEFAULT_FORTNITE_KDU_URL = "/downloads/fortnite/KDU.exe";
const DEFAULT_FORTNITE_KDU_SHA256 =
  "106a11e14692c86ddd53b619c3f34f6ffd6cc2a8faf8c7136eecf35a068b8e73";
const DEFAULT_FORTNITE_KDU_DLL_URL = "/downloads/fortnite/drv64.dll";
const DEFAULT_FORTNITE_KDU_DLL_SHA256 =
  "569a972653a7e5cd85f773b667e6d68d0c2bbc4568df16e74eaa602a91dfa9b1";
const DEFAULT_FORTNITE_DLL_URL = "/downloads/fortnite/fortnite-usermode.dll";
const DEFAULT_FORTNITE_DLL_SHA256 =
  "e44d588e80fe45e8d379cf09038301c7a9b7e98ea4ce819b6d85369c9a3d1efa";
const DEFAULT_FORTNITE_OFFSETS_URL = "/downloads/fortnite/offsets.ini";
const DEFAULT_FORTNITE_OFFSETS_SHA256 =
  "1463b39e89ec1197ebd33d863354c34e02bc38953b62c324baf24a75fb70e1c8";
const DEFAULT_FORTNITE_LOADER_URL = "/downloads/fortnite/fortnite-loader.exe";
const DEFAULT_FORTNITE_LOADER_SHA256 =
  "c97fe1a3538d630bc9385b920b4af92766fc88b4c6a9a72ad4854af52ad6b661";
const DEFAULT_FORTNITE_HOST_URL = "/downloads/fortnite/fortnite-host.exe";
const DEFAULT_FORTNITE_HOST_SHA256 =
  "3d902259a2bb5c7d8991bc2acb4b7cea70bad44f7a3ef9c4d1a7aab4f6f975c9";
const DEFAULT_FORTNITE_PACKAGE_VERSION = "1.0";

export type LaunchTicketPayload = {
  sub: string;
  usr: string;
  prd: "r6";
  iat: number;
  exp: number;
  jti: string;
};

export type LauncherManifest = {
  packageUrl: string;
  packageSha256: string | null;
  packageVersion: string;
  bypassUrl: string;
  bypassSha256: string | null;
};

export type Cs2PanelManifest = {
  product: "cs2";
  // Crispy.exe (externo, opcao padrao)
  cheatUrl: string;
  cheatSha256: string | null;
  cheatVersion: string;
  // Deadstar (segunda opcao: loader + injetor + DLL)
  deadstarVersion: string;
  deadstarLoaderUrl: string;
  deadstarLoaderSha256: string | null;
  deadstarInjectorUrl: string;
  deadstarInjectorSha256: string | null;
  deadstarDllUrl: string;
  deadstarDllSha256: string | null;
};

export type BloodstrikePanelManifest = {
  product: "bloodstrike";
  cheatUrl: string;
  cheatSha256: string | null;
  cheatVersion: string;
};

export type ValorantPanelManifest = {
  product: "valorant";
  cheatUrl: string;
  cheatSha256: string | null;
  cheatVersion: string;
};

export type R6PanelManifest = LauncherManifest & { product: "r6" };

export type FortnitePanelManifest = {
  product: "fortnite";
  driverUrl: string;
  driverSha256: string | null;
  kduUrl: string;
  kduSha256: string | null;
  kduDllUrl: string;
  kduDllSha256: string | null;
  dllUrl: string;
  dllSha256: string | null;
  offsetsUrl: string;
  offsetsSha256: string | null;
  loaderUrl: string;
  loaderSha256: string | null;
  hostUrl: string;
  hostSha256: string | null;
  packageVersion: string;
};

export type PanelManifest =
  | Cs2PanelManifest
  | R6PanelManifest
  | BloodstrikePanelManifest
  | ValorantPanelManifest
  | FortnitePanelManifest;

export type LauncherTicketResult =
  | {
      ok: true;
      ticket: string;
      expiresAt: number;
      launchUrl: string;
    }
  | { ok: false; message: string; sessionExpired?: boolean };

export type LauncherAuthorizeResult =
  | { ok: true; user: string; expiresAt: string | null; manifest: LauncherManifest }
  | { ok: false; message: string; status: number };

function ticketSecret(): string {
  const secret =
    process.env["LAUNCHER_SECRET"] ??
    process.env["PAID_KEY_SECRET"] ??
    process.env["FREE_KEY_SECRET"] ??
    process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("LAUNCHER_SECRET_MISSING");
  return secret;
}

function toHex(bytes: Uint8Array): string {
  let output = "";
  for (const byte of bytes) output += byte.toString(16).padStart(2, "0");
  return output;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const padded = value
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(value.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

function sign(payloadPart: string, secret: string): string {
  return toHex(hmac(sha256, encoder.encode(secret), encoder.encode(payloadPart)));
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
}

function absoluteUrl(value: string, origin: string): string {
  try {
    return new URL(value, origin).toString();
  } catch {
    return value;
  }
}

export function buildLauncherUrl(ticket: string): string {
  return `${LAUNCHER_PROTOCOL}://launch?ticket=${encodeURIComponent(ticket)}`;
}

export async function issueLaunchTicket(input: {
  licenseId: string;
  username: string;
  ttlSeconds?: number;
}): Promise<{ ticket: string; expiresAt: number }> {
  const now = Math.floor(Date.now() / 1000);
  const ttl = input.ttlSeconds ?? TICKET_TTL_SECONDS;
  const payload: LaunchTicketPayload = {
    sub: input.licenseId,
    usr: input.username,
    prd: "r6",
    iat: now,
    exp: now + ttl,
    jti: randomHex(16),
  };
  const payloadPart = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const signature = sign(payloadPart, ticketSecret());
  return { ticket: `${payloadPart}.${signature}`, expiresAt: payload.exp };
}

export async function verifyLaunchTicket(rawTicket: string): Promise<LaunchTicketPayload | null> {
  if (rawTicket.length < 32 || rawTicket.length > 4096) return null;
  const parts = rawTicket.split(".");
  if (parts.length !== 2) return null;
  const [payloadPart, signature] = parts;
  if (!payloadPart || !signature) return null;

  let expected: string;
  try {
    expected = sign(payloadPart, ticketSecret());
  } catch {
    return null;
  }
  if (!constantTimeEqual(signature, expected)) return null;

  const payloadBytes = base64UrlDecode(payloadPart);
  if (!payloadBytes) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(decoder.decode(payloadBytes));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const valid =
    typeof record["sub"] === "string" &&
    record["sub"].length >= 8 &&
    record["sub"].length <= 64 &&
    typeof record["usr"] === "string" &&
    record["usr"].length >= 1 &&
    record["usr"].length <= 64 &&
    record["prd"] === "r6" &&
    typeof record["iat"] === "number" &&
    Number.isInteger(record["iat"]) &&
    typeof record["exp"] === "number" &&
    Number.isInteger(record["exp"]) &&
    record["exp"] > record["iat"] &&
    typeof record["jti"] === "string" &&
    record["jti"].length >= 16 &&
    record["jti"].length <= 64;
  if (!valid) return null;
  const typed = record as unknown as LaunchTicketPayload;
  if (typed.exp <= Math.floor(Date.now() / 1000)) return null;
  return typed;
}

/**
 * Chamado pelo painel (web session) para gerar o ticket curto que abre o Crispy Launcher.
 * Só contas do produto R6 recebem ticket — uma conta de CS2 nunca inicia o R6.
 */
export async function createR6LaunchTicket(token: string): Promise<LauncherTicketResult> {
  try {
    const { isLicenseFrozen, resolveWebSessionLicense } = await import("@/lib/account.server");
    const session = await resolveWebSessionLicense(token);
    if (!session.ok) {
      return {
        ok: false,
        message: session.message,
        ...(session.sessionExpired ? { sessionExpired: true } : {}),
      };
    }
    const license = session.license;
    if (!isAllAccessUsername(license.username) && authProductForProduct(license.product) !== "r6") {
      return {
        ok: false,
        message: "Sua conta é de CS2. O R6 precisa de uma conta criada com uma key R6.",
      };
    }
    if (!license.isActive) {
      return { ok: false, message: "Conta desativada. Entre em contato com o suporte." };
    }
    if (license.expiresAt && Date.parse(license.expiresAt) <= Date.now()) {
      return { ok: false, message: "Sua licença R6 expirou. Resgate uma key R6 para continuar." };
    }
    if (await isLicenseFrozen(license.licenseId)) {
      return {
        ok: false,
        message: "Licença congelada. Descongele no painel antes de iniciar o R6.",
      };
    }
    const { ticket, expiresAt } = await issueLaunchTicket({
      licenseId: license.licenseId,
      username: license.username,
    });
    return { ok: true, ticket, expiresAt, launchUrl: buildLauncherUrl(ticket) };
  } catch {
    return { ok: false, message: "Não foi possível gerar o ticket de lançamento agora." };
  }
}

function releaseValue(
  release: CheatReleaseEntry | undefined,
  key: keyof CheatReleaseEntry,
): string | undefined {
  const value = release?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * Build publicado pelo painel admin (arquivo no bucket privado) tem prioridade sobre as
 * variáveis de ambiente e os padrões do código. Assim um cheat novo chega no launcher sem
 * precisar republicar o site.
 */
function resolveField(
  release: CheatReleaseEntry | undefined,
  key: keyof CheatReleaseEntry,
  envName: string,
  fallback: string,
  lower = false,
): string {
  const raw = releaseValue(release, key) ?? process.env[envName]?.trim() ?? fallback;
  return lower ? raw.toLowerCase() : raw;
}

/** Monta o manifesto do pacote R6 + bypass a partir do ambiente e do host da requisição. */
export function buildLauncherManifest(
  requestUrl: string,
  release?: CheatReleaseEntry,
): LauncherManifest {
  const origin = new URL(requestUrl).origin;
  return {
    packageUrl: absoluteUrl(
      resolveField(release, "packageUrl", "R6_PACKAGE_URL", DEFAULT_PACKAGE_URL),
      origin,
    ),
    packageSha256: resolveField(
      release,
      "packageSha256",
      "R6_PACKAGE_SHA256",
      DEFAULT_PACKAGE_SHA256,
      true,
    ),
    packageVersion: resolveField(
      release,
      "packageVersion",
      "R6_PACKAGE_VERSION",
      DEFAULT_PACKAGE_VERSION,
    ),
    bypassUrl: absoluteUrl(
      resolveField(release, "bypassUrl", "R6_BYPASS_URL", DEFAULT_BYPASS_URL),
      origin,
    ),
    bypassSha256: resolveField(
      release,
      "bypassSha256",
      "R6_BYPASS_SHA256",
      DEFAULT_BYPASS_SHA256,
      true,
    ),
  };
}

/** Manifesto do cheat externo do Fortnite (driver KM + KDU + DLL + loader + offsets). */
export function buildFortniteManifest(
  requestUrl: string,
  release?: CheatReleaseEntry,
): FortnitePanelManifest {
  const origin = new URL(requestUrl).origin;
  return {
    product: "fortnite",
    driverUrl: absoluteUrl(
      resolveField(release, "driverUrl", "FORTNITE_DRIVER_URL", DEFAULT_FORTNITE_DRIVER_URL),
      origin,
    ),
    driverSha256: resolveField(
      release,
      "driverSha256",
      "FORTNITE_DRIVER_SHA256",
      DEFAULT_FORTNITE_DRIVER_SHA256,
      true,
    ),
    kduUrl: absoluteUrl(
      resolveField(release, "kduUrl", "FORTNITE_KDU_URL", DEFAULT_FORTNITE_KDU_URL),
      origin,
    ),
    kduSha256: resolveField(
      release,
      "kduSha256",
      "FORTNITE_KDU_SHA256",
      DEFAULT_FORTNITE_KDU_SHA256,
      true,
    ),
    kduDllUrl: absoluteUrl(
      resolveField(release, "kduDllUrl", "FORTNITE_KDU_DLL_URL", DEFAULT_FORTNITE_KDU_DLL_URL),
      origin,
    ),
    kduDllSha256: resolveField(
      release,
      "kduDllSha256",
      "FORTNITE_KDU_DLL_SHA256",
      DEFAULT_FORTNITE_KDU_DLL_SHA256,
      true,
    ),
    dllUrl: absoluteUrl(
      resolveField(release, "dllUrl", "FORTNITE_DLL_URL", DEFAULT_FORTNITE_DLL_URL),
      origin,
    ),
    dllSha256: resolveField(
      release,
      "dllSha256",
      "FORTNITE_DLL_SHA256",
      DEFAULT_FORTNITE_DLL_SHA256,
      true,
    ),
    offsetsUrl: absoluteUrl(
      resolveField(release, "offsetsUrl", "FORTNITE_OFFSETS_URL", DEFAULT_FORTNITE_OFFSETS_URL),
      origin,
    ),
    offsetsSha256: resolveField(
      release,
      "offsetsSha256",
      "FORTNITE_OFFSETS_SHA256",
      DEFAULT_FORTNITE_OFFSETS_SHA256,
      true,
    ),
    loaderUrl: absoluteUrl(
      resolveField(release, "loaderUrl", "FORTNITE_LOADER_URL", DEFAULT_FORTNITE_LOADER_URL),
      origin,
    ),
    loaderSha256: resolveField(
      release,
      "loaderSha256",
      "FORTNITE_LOADER_SHA256",
      DEFAULT_FORTNITE_LOADER_SHA256,
      true,
    ),
    hostUrl: absoluteUrl(
      resolveField(release, "hostUrl", "FORTNITE_HOST_URL", DEFAULT_FORTNITE_HOST_URL),
      origin,
    ),
    hostSha256: resolveField(
      release,
      "hostSha256",
      "FORTNITE_HOST_SHA256",
      DEFAULT_FORTNITE_HOST_SHA256,
      true,
    ),
    packageVersion: resolveField(
      release,
      "packageVersion",
      "FORTNITE_PACKAGE_VERSION",
      DEFAULT_FORTNITE_PACKAGE_VERSION,
    ),
  };
}

/** Manifesto do cheat do BloodStrike (executável nokey, aberto como administrador). */
export function buildBloodstrikeManifest(
  requestUrl: string,
  release?: CheatReleaseEntry,
): BloodstrikePanelManifest {
  const origin = new URL(requestUrl).origin;
  return {
    product: "bloodstrike",
    cheatUrl: absoluteUrl(
      resolveField(
        release,
        "cheatUrl",
        "BLOODSTRIKE_CHEAT_URL",
        DEFAULT_BLOODSTRIKE_CHEAT_URL,
      ),
      origin,
    ),
    cheatSha256: resolveField(
      release,
      "cheatSha256",
      "BLOODSTRIKE_CHEAT_SHA256",
      DEFAULT_BLOODSTRIKE_CHEAT_SHA256,
      true,
    ),
    cheatVersion: resolveField(
      release,
      "cheatVersion",
      "BLOODSTRIKE_CHEAT_VERSION",
      DEFAULT_BLOODSTRIKE_CHEAT_VERSION,
    ),
  };
}

/**
 * Manifesto do cheat do Valorant: executável único baixado e aberto como administrador,
 * já com a key predefinida; o site controla o acesso pela key VAL- da conta.
 */
export function buildValorantManifest(
  requestUrl: string,
  release?: CheatReleaseEntry,
): ValorantPanelManifest {
  const origin = new URL(requestUrl).origin;
  return {
    product: "valorant",
    cheatUrl: absoluteUrl(
      resolveField(release, "cheatUrl", "VALORANT_CHEAT_URL", DEFAULT_VALORANT_CHEAT_URL),
      origin,
    ),
    cheatSha256: resolveField(
      release,
      "cheatSha256",
      "VALORANT_CHEAT_SHA256",
      DEFAULT_VALORANT_CHEAT_SHA256,
      true,
    ),
    cheatVersion: resolveField(
      release,
      "cheatVersion",
      "VALORANT_CHEAT_VERSION",
      DEFAULT_VALORANT_CHEAT_VERSION,
    ),
  };
}

/**
 * Troca URLs locais `/downloads/...` por links assinados curtos quando há bucket privado
 * (`PRIVATE_DOWNLOADS_BUCKET`). Sem bucket configurado, mantém a URL estática (compatível
 * com launchers antigos).
 */
function gateManifestDownloads<T extends object>(manifest: T, origin: string): T {
  const result: Record<string, unknown> = { ...(manifest as Record<string, unknown>) };
  for (const [key, value] of Object.entries(result)) {
    if (!key.endsWith("Url") || typeof value !== "string") continue;
    let path: string | null = null;
    if (value.startsWith("/downloads/")) {
      path = value;
    } else {
      try {
        const parsed = new URL(value);
        if (parsed.origin === origin && parsed.pathname.startsWith("/downloads/")) {
          path = parsed.pathname;
        }
      } catch {
        path = null;
      }
    }
    if (!path) continue;
    const signed = signedDownloadUrl(path, origin);
    if (signed) result[key] = signed;
  }
  return result as T;
}

/** Manifesto cru (sem URLs assinadas), já com os overrides publicados pelo painel. */
export function buildRawPanelManifest(
  product: AuthProduct | "fortnite",
  requestUrl: string,
  releases?: CheatReleases,
): PanelManifest {
  const origin = new URL(requestUrl).origin;
  if (product === "fortnite") {
    return buildFortniteManifest(requestUrl, releases?.fortnite);
  }
  if (product === "r6") {
    return { product: "r6", ...buildLauncherManifest(requestUrl, releases?.r6) } as R6PanelManifest;
  }
  if (product === "bloodstrike") {
    return buildBloodstrikeManifest(requestUrl, releases?.bloodstrike);
  }
  if (product === "valorant") {
    return buildValorantManifest(requestUrl, releases?.valorant);
  }
  const cs2: Cs2PanelManifest = {
    product: "cs2",
    cheatUrl: absoluteUrl(
      resolveField(releases?.cs2, "cheatUrl", "CS2_CHEAT_URL", DEFAULT_CS2_CHEAT_URL),
      origin,
    ),
    cheatSha256: resolveField(
      releases?.cs2,
      "cheatSha256",
      "CS2_CHEAT_SHA256",
      DEFAULT_CS2_CHEAT_SHA256,
      true,
    ),
    cheatVersion: resolveField(
      releases?.cs2,
      "cheatVersion",
      "CS2_CHEAT_VERSION",
      DEFAULT_CS2_CHEAT_VERSION,
    ),
    deadstarVersion: resolveField(
      releases?.cs2_deadstar,
      "cheatVersion",
      "CS2_DEADSTAR_VERSION",
      DEFAULT_CS2_DEADSTAR_VERSION,
    ),
    deadstarLoaderUrl: absoluteUrl(
      resolveField(
        releases?.cs2_deadstar,
        "cheatUrl",
        "CS2_DEADSTAR_LOADER_URL",
        DEFAULT_CS2_DEADSTAR_LOADER_URL,
      ),
      origin,
    ),
    deadstarLoaderSha256: resolveField(
      releases?.cs2_deadstar,
      "cheatSha256",
      "CS2_DEADSTAR_LOADER_SHA256",
      DEFAULT_CS2_DEADSTAR_LOADER_SHA256,
      true,
    ),
    deadstarInjectorUrl: absoluteUrl(
      resolveField(
        releases?.cs2_deadstar,
        "injectorUrl",
        "CS2_DEADSTAR_INJECTOR_URL",
        DEFAULT_CS2_DEADSTAR_INJECTOR_URL,
      ),
      origin,
    ),
    deadstarInjectorSha256: resolveField(
      releases?.cs2_deadstar,
      "injectorSha256",
      "CS2_DEADSTAR_INJECTOR_SHA256",
      DEFAULT_CS2_DEADSTAR_INJECTOR_SHA256,
      true,
    ),
    deadstarDllUrl: absoluteUrl(
      resolveField(
        releases?.cs2_deadstar,
        "dllUrl",
        "CS2_DEADSTAR_DLL_URL",
        DEFAULT_CS2_DEADSTAR_DLL_URL,
      ),
      origin,
    ),
    deadstarDllSha256: resolveField(
      releases?.cs2_deadstar,
      "dllSha256",
      "CS2_DEADSTAR_DLL_SHA256",
      DEFAULT_CS2_DEADSTAR_DLL_SHA256,
      true,
    ),
  };
  return cs2;
}

/** Manifesto do jogo no painel unificado (`product` e o id do jogo: `cs2`, `r6`, `bloodstrike` ou `fortnite`). */
export function buildPanelManifest(
  product: AuthProduct | "fortnite",
  requestUrl: string,
  releases?: CheatReleases,
): PanelManifest {
  const origin = new URL(requestUrl).origin;
  return gateManifestDownloads(buildRawPanelManifest(product, requestUrl, releases), origin);
}

/**
 * Manifesto usado em produção: lê os builds publicados pelo painel no bucket privado e
 * aplica sobre os padrões do código. É o que faz o launcher baixar a versão nova sozinho.
 */
export async function buildPanelManifestLive(
  product: AuthProduct | "fortnite",
  requestUrl: string,
): Promise<PanelManifest> {
  const { getCheatReleases } = await import("@/lib/cheat-releases.server");
  const releases = await getCheatReleases();
  return buildPanelManifest(product, requestUrl, releases);
}

/**
 * Chamado pelo CrispyR6.exe: revalida o ticket e a licença no banco e devolve o manifesto
 * de download (URLs configuráveis por env para o pacote R6 que não fica no git).
 */
export async function authorizeLauncher(
  rawTicket: string,
  requestUrl: string,
): Promise<LauncherAuthorizeResult> {
  const payload = await verifyLaunchTicket(rawTicket);
  if (!payload) {
    return {
      ok: false,
      message: "Ticket inválido ou expirado. Inicie novamente pelo painel.",
      status: 401,
    };
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { isLicenseFrozen } = await import("@/lib/account.server");
    const { data: license, error } = await supabaseAdmin
      .from("license_users")
      .select("id, username, product, is_active, expires_at")
      .eq("id", payload.sub)
      .maybeSingle();
    if (error) {
      return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
    }
    if (
      !license ||
      (authProductForProduct(license.product) !== "r6" && !isAllAccessUsername(license.username))
    ) {
      return { ok: false, message: "Conta R6 não encontrada.", status: 403 };
    }
    if (!license.is_active) {
      return {
        ok: false,
        message: "Conta desativada. Entre em contato com o suporte.",
        status: 403,
      };
    }
    if (license.expires_at && Date.parse(license.expires_at) <= Date.now()) {
      return { ok: false, message: "Licença R6 expirada.", status: 403 };
    }
    if (await isLicenseFrozen(license.id)) {
      return { ok: false, message: "Licença congelada no painel.", status: 403 };
    }

    const { getCheatReleases } = await import("@/lib/cheat-releases.server");
    const releases = await getCheatReleases();
    const manifest = gateManifestDownloads(
      buildLauncherManifest(requestUrl, releases.r6),
      new URL(requestUrl).origin,
    );
    return {
      ok: true,
      user: license.username,
      expiresAt: license.expires_at ?? null,
      manifest,
    };
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
  }
}
