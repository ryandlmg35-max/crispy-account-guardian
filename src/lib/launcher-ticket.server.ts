import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

import { authProductForProduct, LAUNCHER_PROTOCOL } from "@/lib/games";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const TICKET_TTL_SECONDS = 5 * 60;
// Cheat CS2 externo (~13 MB). O Crispy.exe global baixa/atualiza esse arquivo na primeira
// execução de uma conta CRISPY. Pode ser sobrescrito por CS2_CHEAT_URL/CS2_CHEAT_SHA256.
const DEFAULT_CS2_CHEAT_URL = "/downloads/cs2/Crispy.exe";
const DEFAULT_CS2_CHEAT_SHA256 = "24c4fd1ea755ab9fcae43fc9e7c459fb0cf24dc7d33f4f3e1e84ab507792cd3e";
const DEFAULT_CS2_CHEAT_VERSION = "1.0";
// Pacote R6 (~126 MB) hospedado no Dropbox; o link direto usa dl=1. Pode ser sobrescrito por
// R6_PACKAGE_URL se o arquivo for movido para outro host.
const DEFAULT_PACKAGE_URL =
  "https://www.dropbox.com/scl/fi/mnjk9f88fgimfgdeah0bn/rcsr6.zip?rlkey=65pt09ekn696j4twoqcp5s1j2&dl=1";
const DEFAULT_PACKAGE_SHA256 = "e0aa6716a97efed3b4a088b4a165f6cb4511de9c82d561efe9a4dc49f04fa388";
const DEFAULT_PACKAGE_VERSION = "1.0";
const DEFAULT_BYPASS_URL = "/downloads/CrispyR6Bypass.exe";
// Hash do build v1.0 compilado por launcher/build.ps1. Atualize (ou defina R6_BYPASS_SHA256)
// quando o bypass for recompilado para forçar a troca nos clientes.
const DEFAULT_BYPASS_SHA256 = "c5419f5370c57a5544e377f5e48afe39414cddf409d502362c76026b594458c8";

/** Produto da licença no banco, também usado no ticket. */
export type LaunchProduct = "crispy" | "r6";

export type LaunchTicketPayload = {
  sub: string;
  usr: string;
  prd: LaunchProduct;
  iat: number;
  exp: number;
  jti: string;
};

export type Cs2LauncherManifest = {
  product: "cs2";
  cheatUrl: string;
  cheatSha256: string | null;
  cheatVersion: string;
};

export type R6LauncherManifest = {
  product: "r6";
  packageUrl: string;
  packageSha256: string | null;
  packageVersion: string;
  bypassUrl: string;
  bypassSha256: string | null;
};

export type LauncherManifest = Cs2LauncherManifest | R6LauncherManifest;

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
  product?: LaunchProduct;
  ttlSeconds?: number;
}): Promise<{ ticket: string; expiresAt: number }> {
  const now = Math.floor(Date.now() / 1000);
  const ttl = input.ttlSeconds ?? TICKET_TTL_SECONDS;
  const payload: LaunchTicketPayload = {
    sub: input.licenseId,
    usr: input.username,
    prd: input.product ?? "crispy",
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
    (record["prd"] === "r6" || record["prd"] === "crispy") &&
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
 * Chamado pelo painel (web session) para gerar o ticket curto que abre o Crispy.exe global.
 * O jogo liberado vem da própria licença — a conta só inicia o cheat da key que ela tem.
 */
export async function createLaunchTicket(token: string): Promise<LauncherTicketResult> {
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
    if (!license.isActive) {
      return { ok: false, message: "Conta desativada. Entre em contato com o suporte." };
    }
    if (license.expiresAt && Date.parse(license.expiresAt) <= Date.now()) {
      return { ok: false, message: "Sua licença expirou. Resgate uma key para continuar." };
    }
    if (await isLicenseFrozen(license.licenseId)) {
      return {
        ok: false,
        message: "Licença congelada. Descongele no painel antes de iniciar o jogo.",
      };
    }
    const { ticket, expiresAt } = await issueLaunchTicket({
      licenseId: license.licenseId,
      username: license.username,
      product: authProductForProduct(license.product),
    });
    return { ok: true, ticket, expiresAt, launchUrl: buildLauncherUrl(ticket) };
  } catch {
    return { ok: false, message: "Não foi possível gerar o ticket de lançamento agora." };
  }
}

/** Monta o manifesto do jogo (cheat CS2 ou pacote R6 + bypass) a partir do ambiente. */
export function buildLauncherManifest(
  product: LaunchProduct,
  requestUrl: string,
): LauncherManifest {
  const origin = new URL(requestUrl).origin;
  if (product === "r6") {
    return {
      product: "r6",
      packageUrl: absoluteUrl(process.env["R6_PACKAGE_URL"] ?? DEFAULT_PACKAGE_URL, origin),
      packageSha256:
        process.env["R6_PACKAGE_SHA256"]?.trim().toLowerCase() || DEFAULT_PACKAGE_SHA256,
      packageVersion: process.env["R6_PACKAGE_VERSION"]?.trim() || DEFAULT_PACKAGE_VERSION,
      bypassUrl: absoluteUrl(process.env["R6_BYPASS_URL"] ?? DEFAULT_BYPASS_URL, origin),
      bypassSha256: process.env["R6_BYPASS_SHA256"]?.trim().toLowerCase() || DEFAULT_BYPASS_SHA256,
    };
  }
  return {
    product: "cs2",
    cheatUrl: absoluteUrl(process.env["CS2_CHEAT_URL"] ?? DEFAULT_CS2_CHEAT_URL, origin),
    cheatSha256: process.env["CS2_CHEAT_SHA256"]?.trim().toLowerCase() || DEFAULT_CS2_CHEAT_SHA256,
    cheatVersion: process.env["CS2_CHEAT_VERSION"]?.trim() || DEFAULT_CS2_CHEAT_VERSION,
  };
}

/**
 * Chamado pelo Crispy.exe: revalida o ticket e a licença no banco e devolve o manifesto do
 * produto da conta (cheat CS2 ou pacote R6 + bypass).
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
    if (!license) {
      return { ok: false, message: "Conta não encontrada.", status: 403 };
    }
    const licenseProduct = authProductForProduct(license.product);
    if (licenseProduct !== payload.prd) {
      return {
        ok: false,
        message: "O jogo do ticket não corresponde à licença desta conta.",
        status: 403,
      };
    }
    if (!license.is_active) {
      return {
        ok: false,
        message: "Conta desativada. Entre em contato com o suporte.",
        status: 403,
      };
    }
    if (license.expires_at && Date.parse(license.expires_at) <= Date.now()) {
      return { ok: false, message: "Licença expirada.", status: 403 };
    }
    if (await isLicenseFrozen(license.id)) {
      return { ok: false, message: "Licença congelada no painel.", status: 403 };
    }

    const manifest = buildLauncherManifest(payload.prd, requestUrl);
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
