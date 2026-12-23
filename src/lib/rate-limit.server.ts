import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

import { licenseKeysTable } from "./license-keys.server";

const encoder = new TextEncoder();
const RATE_LIMIT_PREFIX = "FRL-R-";
const RATE_LIMIT_DIGEST_LENGTH = 16;

function toHex(bytes: Uint8Array): string {
  let output = "";
  for (const byte of bytes) output += byte.toString(16).padStart(2, "0");
  return output;
}

function rateLimitKey(): string {
  // Usa o mesmo segredo das keys grátis quando disponível; fallback para service role.
  return (
    process.env["FREE_KEY_SECRET"]?.trim() || process.env["SUPABASE_SERVICE_ROLE_KEY"]?.trim() || ""
  );
}

export function rateLimitCode(
  scope: string,
  key: string,
  windowSeconds: number,
  nowMs: number = Date.now(),
): { prefix: string; window: number } {
  const bucket = Math.floor(nowMs / Math.max(1, windowSeconds) / 1000);
  const scopePart = scope
    .replace(/[^a-z0-9-]/gi, "")
    .slice(0, 10)
    .toLowerCase();
  const digest = toHex(
    hmac(sha256, encoder.encode(rateLimitKey()), encoder.encode(`${scope}:${key}`)),
  ).slice(0, RATE_LIMIT_DIGEST_LENGTH);
  return { prefix: `${RATE_LIMIT_PREFIX}${scopePart}-${digest}-${bucket}`, window: bucket };
}

/**
 * Consome uma tentativa de uma janela fixa usando `license_keys` como ledger (`FRL-R-`.
 * - Permite até `limit` tentativas por chave a cada `windowSeconds`.
 * - O código determinístico + UNIQUE(code) resolve corrida entre requisições.
 * - Em falha de infraestrutura retorna `true` (fail-open) para não derrubar login/resgate.
 */
export async function consumeRateLimit(
  scope: string,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const normalizedKey = key.trim().toLowerCase();
  if (!normalizedKey || limit <= 0 || !rateLimitKey()) return true;
  const { prefix } = rateLimitCode(scope, normalizedKey, windowSeconds);
  for (let slot = 1; slot <= limit; slot += 1) {
    const code = `${prefix}-${slot}`;
    try {
      const { error } = await licenseKeysTable<{ code: string }>()
        .insert({ code, duration_days: 1 })
        .select("code")
        .single();
      if (!error) return true;
      if (error.code === "23505") continue;
      return true;
    } catch {
      return true;
    }
  }
  return false;
}
