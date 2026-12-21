import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

import {
  dailyLedgerPrefix,
  dailyLedgerSlotCode,
  formatFreeKeyFromDigest,
  FREE_KEY_DEFAULT_DAILY_GLOBAL_LIMIT,
  FREE_KEY_DEFAULT_DAILY_IP_LIMIT,
  FREE_KEY_DURATION_DAYS,
  FREE_KEY_MAX_DAILY_GLOBAL_LIMIT,
  FREE_KEY_MAX_DAILY_IP_LIMIT,
  normalizeFreeKeyEmail,
  parseDailyLimit,
  pcLedgerCode,
  utcDayKey,
  type FreeKeyClaimInput,
  type FreeKeyClaimResult,
} from "./free-key-model";
import { licenseKeysTable } from "./license-keys.server";

const encoder = new TextEncoder();
const FREE_KEY_DOMAIN = "crispy-free-key-v1";
const PC_HASH_HEX_LENGTH = 24;
const IP_HASH_HEX_LENGTH = 16;
const SLOT_RESERVE_ATTEMPTS = 5;
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

type ReserveResult = { ok: true; code: string } | { ok: false; reason: "limit" | "error" };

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

// Trava de 1 resgate por dispositivo/PC: hash HMAC do deviceId persistente
// combinado com o fingerprint estável do navegador.
export function freeDeviceLockCodeFor(
  deviceId: string,
  deviceFingerprint: string,
  secret: string = freeKeySecret(),
): string {
  const hash = hmacHex(
    secret,
    `${FREE_KEY_DOMAIN}:pc:${deviceId.trim()}|${deviceFingerprint.trim()}`,
  ).slice(0, PC_HASH_HEX_LENGTH);
  return pcLedgerCode(hash);
}

export function freeKeyIpHash(ip: string, secret: string = freeKeySecret()): string {
  const normalizedIp = ip.trim().toLowerCase() || "unknown";
  return hmacHex(secret, `${FREE_KEY_DOMAIN}:ip:${normalizedIp}`).slice(0, IP_HASH_HEX_LENGTH);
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

async function reservePcLock(code: string): Promise<ReserveResult> {
  const { error } = await licenseKeysTable<{ code: string }>()
    .insert({ code, duration_days: FREE_KEY_DURATION_DAYS, expires_at: null })
    .select("code")
    .single();
  if (!error) return { ok: true, code };
  if (error.code === "23505") return { ok: false, reason: "limit" };
  return { ok: false, reason: "error" };
}

async function reserveDailySlot(prefix: string, limit: number): Promise<ReserveResult> {
  const { data, error } = await licenseKeysTable<Array<{ code: string }>>()
    .select("code")
    .ilike("code", `${prefix}%`);
  if (error || !Array.isArray(data)) return { ok: false, reason: "error" };

  const used = new Set(data.map((row) => row.code));
  if (used.size >= limit) return { ok: false, reason: "limit" };

  let slot = 1;
  while (slot <= limit && used.has(dailyLedgerSlotCode(prefix, slot))) slot += 1;
  if (slot > limit) return { ok: false, reason: "limit" };

  for (let attempt = 0; attempt < SLOT_RESERVE_ATTEMPTS && slot <= limit; attempt += 1) {
    const code = dailyLedgerSlotCode(prefix, slot);
    const { error: insertError } = await licenseKeysTable<{ code: string }>()
      .insert({ code, duration_days: FREE_KEY_DURATION_DAYS, expires_at: null })
      .select("code")
      .single();
    if (!insertError) return { ok: true, code };
    if (insertError.code !== "23505") return { ok: false, reason: "error" };
    used.add(code);
    slot += 1;
  }
  return { ok: false, reason: "error" };
}

async function releaseReservations(codes: string[]): Promise<void> {
  await Promise.all(
    codes.map(async (code) => {
      try {
        await licenseKeysTable<{ code: string }>().delete().eq("code", code);
      } catch {
        // Se a limpeza falhar, a reserva diária expira sozinha na virada do dia.
      }
    }),
  );
}

export async function claimFreeLicenseKeyForEmail(
  input: FreeKeyClaimInput,
): Promise<FreeKeyClaimResult> {
  let secret: string;
  let code: string;
  try {
    secret = freeKeySecret();
    code = freeLicenseKeyCodeForEmail(input.email, secret);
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

  const dayKey = utcDayKey(new Date());
  const ipHash = freeKeyIpHash(input.ip ?? "unknown", secret);
  const globalPrefix = dailyLedgerPrefix("G", dayKey);
  const ipPrefix = dailyLedgerPrefix("I", dayKey, ipHash);
  const globalLimit = parseDailyLimit(
    process.env["FREE_KEY_DAILY_GLOBAL_LIMIT"],
    FREE_KEY_DEFAULT_DAILY_GLOBAL_LIMIT,
    FREE_KEY_MAX_DAILY_GLOBAL_LIMIT,
  );
  const ipLimit = parseDailyLimit(
    process.env["FREE_KEY_DAILY_IP_LIMIT"],
    FREE_KEY_DEFAULT_DAILY_IP_LIMIT,
    FREE_KEY_MAX_DAILY_IP_LIMIT,
  );

  const reserved: string[] = [];
  try {
    const pcCode = freeDeviceLockCodeFor(input.deviceId, input.deviceFingerprint, secret);
    const pcReservation = await reservePcLock(pcCode);
    if (!pcReservation.ok) {
      if (pcReservation.reason === "limit") {
        return { ok: false, message: "Este dispositivo já resgatou uma key gratuita." };
      }
      return {
        ok: false,
        message: "Não foi possível liberar a key grátis agora. Tente novamente.",
      };
    }
    reserved.push(pcReservation.code);

    const ipReservation = await reserveDailySlot(ipPrefix, ipLimit);
    if (!ipReservation.ok) {
      await releaseReservations(reserved);
      if (ipReservation.reason === "limit") {
        return {
          ok: false,
          message: "Este IP já atingiu o limite diário de keys gratuitas. Tente novamente amanhã.",
        };
      }
      return {
        ok: false,
        message: "Não foi possível liberar a key grátis agora. Tente novamente.",
      };
    }
    reserved.push(ipReservation.code);

    const globalReservation = await reserveDailySlot(globalPrefix, globalLimit);
    if (!globalReservation.ok) {
      await releaseReservations(reserved);
      if (globalReservation.reason === "limit") {
        return {
          ok: false,
          message: "O limite diário de keys gratuitas foi atingido. Tente novamente amanhã.",
        };
      }
      return {
        ok: false,
        message: "Não foi possível liberar a key grátis agora. Tente novamente.",
      };
    }
    reserved.push(globalReservation.code);

    const { data: insertedKey, error: insertError } = await licenseKeysTable<{ code: string }>()
      .insert({ code, duration_days: FREE_KEY_DURATION_DAYS, expires_at: null })
      .select("code")
      .single();

    if (insertError || !insertedKey) {
      await releaseReservations(reserved);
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
    await releaseReservations(reserved);
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }
}
