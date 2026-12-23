import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

import type { GameId } from "./games";
import {
  emailLedgerCode,
  formatFreeKeyFromDigest,
  FREE_KEY_DURATION_DAYS,
  freeKeyDurationHoursForGame,
  freeKeyDurationLabelForGame,
  freeKeyPrefixForGame,
  isFreeKeyGame,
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
// CS2 mantém o domínio antigo para que keys já resgatadas continuem travando o e-mail.
export function freeLicenseKeyCodeForEmail(
  email: string,
  game: GameId = "cs2",
  secret: string = freeKeySecret(),
): string {
  const normalized = normalizeFreeKeyEmail(email);
  const domainInput =
    game === "cs2"
      ? `${FREE_KEY_DOMAIN}:${normalized}`
      : `${FREE_KEY_DOMAIN}:${game}:${normalized}`;
  const digest = hmac(sha256, encoder.encode(secret), encoder.encode(domainInput));
  return formatFreeKeyFromDigest(digest, freeKeyPrefixForGame(game));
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

// Trava de 1 resgate por e-mail entre todos os jogos (FRL-E- fica oculto no admin).
export function freeEmailLockCodeFor(email: string, secret: string = freeKeySecret()): string {
  const normalized = normalizeFreeKeyEmail(email);
  const hash = hmacHex(secret, `${FREE_KEY_DOMAIN}:email:${normalized}`).slice(
    0,
    PC_HASH_HEX_LENGTH,
  );
  return emailLedgerCode(hash);
}

export function turnstileConfigured(): boolean {
  return Boolean(process.env["TURNSTILE_SECRET_KEY"]?.trim());
}

async function verifyTurnstileToken(token: string, ip?: string): Promise<boolean> {
  const secret = process.env["TURNSTILE_SECRET_KEY"]?.trim();
  // Turnstile opcional: só bloqueia quando a chave secreta está configurada.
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

async function reserveLedger(
  code: string,
  durationDays: number,
): Promise<"reserved" | "taken" | "error"> {
  const { error } = await licenseKeysTable<{ code: string }>()
    .insert({ code, duration_days: durationDays, expires_at: null })
    .select("code")
    .single();
  if (!error) return "reserved";
  if (error.code === "23505") return "taken";
  return "error";
}

async function releaseLedger(code: string): Promise<void> {
  try {
    await licenseKeysTable<{ code: string }>().delete().eq("code", code);
  } catch {
    // Falha de limpeza não pode liberar o e-mail/PC indevidamente.
  }
}

export async function claimFreeLicenseKeyForEmail(
  input: FreeKeyClaimInput,
): Promise<FreeKeyClaimResult> {
  const requestedGame = (input.game ?? "cs2").trim().toLowerCase();
  if (!isFreeKeyGame(requestedGame)) {
    return { ok: false, message: "Escolha um jogo válido para a key grátis." };
  }
  const game: GameId = requestedGame;

  let secret: string;
  let code: string;
  let legacyCs2Code: string;
  let pcCode: string;
  let emailCode: string;
  try {
    secret = freeKeySecret();
    code = freeLicenseKeyCodeForEmail(input.email, game, secret);
    legacyCs2Code = freeLicenseKeyCodeForEmail(input.email, "cs2", secret);
    pcCode = freePcLockCodeFor(input.deviceFingerprint, secret);
    emailCode = freeEmailLockCodeFor(input.email, secret);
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

  {
    const { consumeRateLimit } = await import("./rate-limit.server");
    const ipKey = input.ip && input.ip !== "unknown" ? input.ip : "";
    const [byIp, byEmail] = await Promise.all([
      ipKey ? consumeRateLimit("free-ip", ipKey, 10, 600) : Promise.resolve(true),
      consumeRateLimit("free-email", input.email.toLowerCase(), 10, 600),
    ]);
    if (!byIp || !byEmail) {
      return {
        ok: false,
        message: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
      };
    }
  }

  const { data: existingEmailLock, error: emailLockError } = await licenseKeysTable<{
    code: string;
  }>()
    .select("code")
    .eq("code", emailCode)
    .maybeSingle();
  if (emailLockError) {
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }
  const legacyCheckCode = game === "cs2" ? code : legacyCs2Code;
  const { data: existingLegacyKey, error: legacyError } = await licenseKeysTable<{
    code: string;
  }>()
    .select("code")
    .eq("code", legacyCheckCode)
    .maybeSingle();
  if (legacyError) {
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }
  if (existingEmailLock || existingLegacyKey) {
    return { ok: false, message: "Este e-mail já resgatou uma key gratuita." };
  }

  const { data: existingCode, error: existingError } = await licenseKeysTable<{ code: string }>()
    .select("code")
    .eq("code", code)
    .maybeSingle();
  if (existingError) {
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }
  if (existingCode) {
    return { ok: false, message: "Este e-mail já resgatou uma key gratuita." };
  }

  const emailReservation = await reserveLedger(emailCode, FREE_KEY_DURATION_DAYS);
  if (emailReservation !== "reserved") {
    if (emailReservation === "taken") {
      return { ok: false, message: "Este e-mail já resgatou uma key gratuita." };
    }
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }

  const pcReservation = await reserveLedger(pcCode, FREE_KEY_DURATION_DAYS);
  if (pcReservation !== "reserved") {
    await releaseLedger(emailCode);
    if (pcReservation === "taken") {
      return {
        ok: false,
        message: "Este PC já resgatou a key gratuita. Para renovar, use uma key paga.",
      };
    }
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }

  try {
    // duration_days fica 1 (constraint do banco); a key de 3 horas é reconhecida pelo
    // prefixo R6H-/BSH- no cadastro (isThreeHourFreeKeyCode/keyDurationHours).
    const { data: insertedKey, error: insertError } = await licenseKeysTable<{ code: string }>()
      .insert({ code, duration_days: FREE_KEY_DURATION_DAYS, expires_at: null })
      .select("code")
      .single();

    if (insertError || !insertedKey) {
      await releaseLedger(pcCode);
      await releaseLedger(emailCode);
      if (insertError?.code === "23505") {
        return { ok: false, message: "Este e-mail já resgatou uma key gratuita." };
      }
      return {
        ok: false,
        message: "Não foi possível liberar a key grátis agora. Tente novamente.",
      };
    }

    return {
      ok: true,
      key: insertedKey.code,
      game,
      durationDays: FREE_KEY_DURATION_DAYS,
      durationHours: freeKeyDurationHoursForGame(game),
      durationLabel: freeKeyDurationLabelForGame(game),
    };
  } catch {
    await releaseLedger(pcCode);
    await releaseLedger(emailCode);
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }
}
