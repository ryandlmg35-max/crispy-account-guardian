export type FreeKeyClaimResult =
  { ok: true; key: string; durationDays: number } | { ok: false; message: string };

export type FreeKeyClaimInput = {
  email: string;
  deviceId: string;
  deviceFingerprint: string;
  turnstileToken?: string;
  ip?: string;
};

export const FREE_KEY_DURATION_DAYS = 1;
export const FREE_KEY_LEDGER_PREFIX = "FRL-";
export const FREE_KEY_PC_LEDGER_PREFIX = "FRL-P-";
export const FREE_KEY_GLOBAL_LEDGER_PREFIX = "FRL-G-";
export const FREE_KEY_IP_LEDGER_PREFIX = "FRL-I-";
export const FREE_KEY_DEFAULT_DAILY_IP_LIMIT = 2;
export const FREE_KEY_DEFAULT_DAILY_GLOBAL_LIMIT = 100;
export const FREE_KEY_MAX_DAILY_IP_LIMIT = 50;
export const FREE_KEY_MAX_DAILY_GLOBAL_LIMIT = 1000;

const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const KEY_PREFIX = "CRISPY";
const KEY_BODY_LENGTH = 12;

export function formatFreeKeyFromDigest(digest: Uint8Array): string {
  if (digest.length < KEY_BODY_LENGTH) {
    throw new Error("Digest curto demais para gerar uma key.");
  }
  let body = "";
  for (let index = 0; index < KEY_BODY_LENGTH; index += 1) {
    body += KEY_ALPHABET.charAt((digest[index] ?? 0) & 31);
  }
  return `${KEY_PREFIX}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

// Normaliza variações comuns do mesmo e-mail para impedir resgate repetido.
export function normalizeFreeKeyEmail(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return trimmed;

  let local = trimmed.slice(0, at);
  let domain = trimmed.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") {
    local = local.split("+")[0]?.replace(/\./g, "") ?? "";
    domain = "gmail.com";
  }
  return `${local}@${domain}`;
}

export function isFreeKeyLedgerCode(code: string): boolean {
  return code.startsWith(FREE_KEY_LEDGER_PREFIX);
}

// Dia UTC para que o teto diário vire em um horário consistente no servidor.
export function utcDayKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear().toString().padStart(4, "0");
  const month = (now.getUTCMonth() + 1).toString().padStart(2, "0");
  const day = now.getUTCDate().toString().padStart(2, "0");
  return `${year}${month}${day}`;
}

export function pcLedgerCode(pcHash: string): string {
  return `${FREE_KEY_PC_LEDGER_PREFIX}${pcHash}`;
}

export function dailyLedgerPrefix(kind: "G" | "I", dayKey: string, scopeHash?: string): string {
  if (kind === "G") return `${FREE_KEY_GLOBAL_LEDGER_PREFIX}${dayKey}-`;
  if (!scopeHash) throw new Error("Escopo diário ausente.");
  return `${FREE_KEY_IP_LEDGER_PREFIX}${dayKey}-${scopeHash}-`;
}

export function dailyLedgerSlotCode(prefix: string, slot: number): string {
  if (!Number.isInteger(slot) || slot < 1) {
    throw new Error("Slot diário inválido.");
  }
  return `${prefix}${slot.toString().padStart(3, "0")}`;
}

export function parseDailyLimit(raw: string | undefined, fallback: number, max: number): number {
  const parsed = Number.parseInt((raw ?? "").trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

// Prefere cabeçalhos injetados pela borda (Cloudflare) antes do X-Forwarded-For.
export function pickClientIp(headers: Headers): string {
  const candidates = [
    headers.get("cf-connecting-ip"),
    headers.get("true-client-ip"),
    headers.get("x-real-ip"),
    headers.get("x-forwarded-for")?.split(",")[0],
  ];
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) return value.slice(0, 64);
  }
  return "unknown";
}
