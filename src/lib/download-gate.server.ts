import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const DOWNLOAD_TTL_SECONDS = 5 * 60;
const ALLOWED_PREFIX = "/downloads/";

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

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
}

export function privateDownloadsBucket(): string {
  return process.env["PRIVATE_DOWNLOADS_BUCKET"]?.trim() ?? "";
}

export function downloadSigningSecret(): string {
  return (
    process.env["DOWNLOAD_SIGNING_SECRET"]?.trim() ||
    process.env["LAUNCHER_SECRET"]?.trim() ||
    process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ||
    ""
  );
}

function signPayload(payloadPart: string, secret: string): string {
  return toHex(
    hmac(sha256, encoder.encode(secret), encoder.encode(`crispy-download-v1:${payloadPart}`)),
  );
}

/**
 * Gera URL de download assinada e curta (5 min) para um arquivo em `/downloads/...`.
 * Só é usada quando há um bucket privado configurado; sem bucket o manifesto mantém a URL
 * estática para não quebrar launchers já instalados.
 */
export function signedDownloadUrl(downloadPath: string, origin: string): string | null {
  if (
    !downloadPath.startsWith(ALLOWED_PREFIX) ||
    downloadPath.includes("..") ||
    !privateDownloadsBucket()
  ) {
    return null;
  }
  const secret = downloadSigningSecret();
  if (!secret) return null;
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    encoder.encode(JSON.stringify({ p: downloadPath, e: now + DOWNLOAD_TTL_SECONDS })),
  );
  const signature = signPayload(payload, secret);
  const base = origin.replace(/\/+$/, "");
  return `${base}/api/public/download?token=${encodeURIComponent(`${payload}.${signature}`)}`;
}

export type VerifiedDownload = { ok: true; path: string } | { ok: false; status: number };

export function verifyDownloadToken(
  token: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): VerifiedDownload {
  if (token.length < 16 || token.length > 2048) return { ok: false, status: 400 };
  const parts = token.split(".");
  if (parts.length !== 2) return { ok: false, status: 400 };
  const [payloadPart, signature] = parts;
  if (!payloadPart || !signature) return { ok: false, status: 400 };
  const secret = downloadSigningSecret();
  if (!secret) return { ok: false, status: 503 };
  if (!constantTimeEqual(signature, signPayload(payloadPart, secret))) {
    return { ok: false, status: 403 };
  }
  const bytes = base64UrlDecode(payloadPart);
  if (!bytes) return { ok: false, status: 400 };
  try {
    const parsed = JSON.parse(decoder.decode(bytes)) as { p?: unknown; e?: unknown };
    if (typeof parsed.p !== "string" || typeof parsed.e !== "number") {
      return { ok: false, status: 400 };
    }
    if (!parsed.p.startsWith(ALLOWED_PREFIX) || parsed.p.includes("..")) {
      return { ok: false, status: 403 };
    }
    if (parsed.e <= nowSeconds) return { ok: false, status: 410 };
    return { ok: true, path: parsed.p };
  } catch {
    return { ok: false, status: 400 };
  }
}

/** Cria uma signed URL temporária no Supabase Storage privado. */
export async function createStorageSignedUrl(
  objectPath: string,
): Promise<{ ok: true; url: string } | { ok: false }> {
  const bucket = privateDownloadsBucket();
  const supabaseUrl = process.env["SUPABASE_URL"]?.trim().replace(/\/+$/, "") ?? "";
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() ?? "";
  if (!bucket || !supabaseUrl || !serviceKey) return { ok: false };
  try {
    const encodedPath = objectPath
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    const response = await fetch(
      `${supabaseUrl}/storage/v1/object/sign/${encodeURIComponent(bucket)}/${encodedPath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ expiresIn: 120 }),
      },
    );
    if (!response.ok) return { ok: false };
    const payload = (await response.json()) as { signedURL?: string; signedUrl?: string };
    const signed = payload.signedURL ?? payload.signedUrl;
    if (!signed) return { ok: false };
    if (/^https?:\/\//i.test(signed)) return { ok: true, url: signed };
    return {
      ok: true,
      url: `${supabaseUrl}/storage/v1${signed.startsWith("/") ? "" : "/"}${signed}`,
    };
  } catch {
    return { ok: false };
  }
}
