import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

import {
  formatFreeKeyFromDigest,
  FREE_KEY_DURATION_DAYS,
  normalizeFreeKeyEmail,
  pcLedgerCode,
  type FreeKeyClaimInput,
  type FreeKeyClaimResult,
} from "./free-key-model";
import { licenseKeysTable } from "./license-keys.server";

const encoder = new TextEncoder();
const FREE_KEY_DOMAIN = "crispy-free-key-v1";
const PC_HASH_HEX_LENGTH = 32;
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function freeKeySecret(): string {
  const secret = process.env["FREE_KEY_SECRET"] ?? process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("FREE_KEY_SECRET_MISSING");
  return secret;
}

function toHex(bytes: Uint8Array): string {
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

function hmacHex(secret: string, value: string): string {
  return toHex(hmac(sha256, encoder.encode(secret), encoder.encode(value)));
}

// O código é derivado do e-mail normalizado. O UNIQUE de license_keys.code
// garante um único resgate por e-mail sem precisar alterar o schema.
export function freeLicenseKeyCodeForEmail(
  email: string,
  secret: string = freeKeySecret(),
): string {
  const normalized = normalizeFreeKeyEmail(email);
  const digest = hmac(
    sha256,
    encoder.encode(secret),
    encoder.encode(`${FREE_KEY_DOMAIN}:${normalized}`),
  );
  return formatFreeKeyFromDigest(digest);
}

// Trava de 1 resgate por PC: hash HMAC do fingerprint estável do navegador.
// Não depende de localStorage/cookies, então limpar dados ou abrir aba anônima
// no mesmo navegador/máquina continua batendo no mesmo bloqueio permanente.
export function freePcLockCodeFor(
  deviceFingerprint: string,
  secret: string = freeKeySecret(),
): string {
  const fingerprint = deviceFingerprint.trim();
  if (!fingerprint) throw new Error("FINGERPRINT_MISSING");
  const hash = hmacHex(secret, `${FREE_KEY_DOMAIN}:pc:${fingerprint}`).slice(0, PC_HASH_HEX_LENGTH);
  return pcLedgerCode(hash);
}

export function turnstileConfigured(): boolean {
  return Boolean(process.env["TURNSTILE_SECRET_KEY"]?.trim());
}

async function verifyTurnstileToken(token: string, ip?: string): Promise<boolean> {
  const secret = process.env["TURNSTILE_SECRET_KEY"]?.trim();
  if (!secret) return true;
  const trimmedToken = token.trim();
  if (!trimmedToken) return false;
  try {
    const body = new URLSearchParams({ secret, response: trimmedToken });
    if (ip && ip.trim() && ip.trim() !== "unknown") body.set("remoteip", ip.trim());
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!response.ok) return false;
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    return false;
  }
}

async function reservePcLock(code: string): Promise<"reserved" | "taken" | "error"> {
  const { error } = await licenseKeysTable<{ code: string }>()
    .insert({ code, duration_days: FREE_KEY_DURATION_DAYS, expires_at: null })
    .select("code")
    .single();
  if (!error) return "reserved";
  if (error.code === "23505") return "taken";
  return "error";
}

async function releasePcLock(code: string): Promise<void> {
  try {
    await licenseKeysTable<{ code: string }>().delete().eq("code", code);
  } catch {
    // Falha de limpeza não pode liberar o PC indevidamente.
  }
}

export async function claimFreeLicenseKeyForEmail(
  input: FreeKeyClaimInput,
): Promise<FreeKeyClaimResult> {
  let secret: string;
  let code: string;
  let pcCode: string;
  try {
    secret = freeKeySecret();
    code = freeLicenseKeyCodeForEmail(input.email, secret);
    pcCode = freePcLockCodeFor(input.deviceFingerprint, secret);
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível." };
  }

  if (turnstileConfigured()) {
    const verified = await verifyTurnstileToken(input.turnstileToken ?? "", input.ip);
    if (!verified) {
      return {
        ok: false,
        message:
          "Não foi possível confirmar a verificação antiabuso. Recarregue a página e tente novamente.",
      };
    }
  }

  const { data: existing, error: existingError } = await licenseKeysTable<{ code: string }>()
    .select("code")
    .eq("code", code)
    .maybeSingle();
  if (existingError) {
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }
  if (existing) {
    return { ok: false, message: "Este e-mail já resgatou uma key gratuita." };
  }

  const pcReservation = await reservePcLock(pcCode);
  if (pcReservation !== "reserved") {
    if (pcReservation === "taken") {
      return {
        ok: false,
        message: "Este PC já resgatou a key gratuita. Para renovar, use uma key paga.",
      };
    }
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }

  try {
    const { data: insertedKey, error: insertError } = await licenseKeysTable<{ code: string }>()
      .insert({ code, duration_days: FREE_KEY_DURATION_DAYS, expires_at: null })
      .select("code")
      .single();

    if (insertError || !insertedKey) {
      await releasePcLock(pcCode);
      if (insertError?.code === "23505") {
        return { ok: false, message: "Este e-mail já resgatou uma key gratuita." };
      }
      return {
        ok: false,
        message: "Não foi possível liberar a key grátis agora. Tente novamente.",
      };
    }

    return { ok: true, key: insertedKey.code, durationDays: FREE_KEY_DURATION_DAYS };
  } catch {
    await releasePcLock(pcCode);
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }
}
