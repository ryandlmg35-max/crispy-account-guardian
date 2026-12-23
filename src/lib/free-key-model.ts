import type { GameId } from "./games";

export type FreeKeyClaimResult =
  | {
      ok: true;
      key: string;
      game: GameId;
      durationDays: number;
      durationHours: number;
      durationLabel: string;
    }
  | { ok: false; message: string };

export type FreeKeyClaimInput = {
  email: string;
  deviceFingerprint: string;
  game?: GameId;
  turnstileToken?: string;
  ip?: string;
};

export const FREE_KEY_DURATION_DAYS = 1;
export const FREE_KEY_SHORT_DURATION_HOURS = 3;
export const FREE_KEY_LONG_DURATION_HOURS = 24;
export const FREE_KEY_LEDGER_PREFIX = "FRL-";
export const FREE_KEY_EMAIL_LEDGER_PREFIX = "FRL-E-";
export const FREE_KEY_PC_LEDGER_PREFIX = "FRL-P-";

const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const KEY_PREFIX = "CRISPY";
const KEY_BODY_LENGTH = 12;

export const FREE_KEY_GAMES: GameId[] = ["cs2", "r6", "bloodstrike", "valorant"];

export function isFreeKeyGame(value: string): value is GameId {
  return (FREE_KEY_GAMES as string[]).includes(value);
}

/** Prefixo da key grátis: CS2 usa CRISPY (1 dia); R6H/BSH/VALH marcam as keys de 3 horas. */
export function freeKeyPrefixForGame(game: GameId): string {
  if (game === "r6") return "R6H";
  if (game === "bloodstrike") return "BSH";
  if (game === "valorant") return "VALH";
  return "CRISPY";
}

export function freeKeyDurationHoursForGame(game: GameId): number {
  return game === "cs2" ? FREE_KEY_LONG_DURATION_HOURS : FREE_KEY_SHORT_DURATION_HOURS;
}

export function freeKeyDurationLabelForGame(game: GameId): string {
  return game === "cs2" ? "1 dia" : "3 horas";
}

/** Keys grátis de R6H-/BSH-/VALH- liberam 3 horas; o restante usa duration_days do banco. */
export function isThreeHourFreeKeyCode(code: string): boolean {
  const compact = code.trim().toUpperCase();
  return compact.startsWith("R6H-") || compact.startsWith("BSH-") || compact.startsWith("VALH-");
}

/** Duração real da key em horas: 3 horas para keys de teste R6H/BSH/VALH, senão duration_days. */
export function keyDurationHours(code: string, durationDays: number): number {
  if (isThreeHourFreeKeyCode(code)) return FREE_KEY_SHORT_DURATION_HOURS;
  return durationDays * 24;
}

export function formatFreeKeyFromDigest(digest: Uint8Array, prefix: string = KEY_PREFIX): string {
  if (digest.length < KEY_BODY_LENGTH) {
    throw new Error("Digest curto demais para gerar uma key.");
  }
  let body = "";
  for (let index = 0; index < KEY_BODY_LENGTH; index += 1) {
    body += KEY_ALPHABET.charAt((digest[index] ?? 0) & 31);
  }
  return `${prefix}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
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

export function pcLedgerCode(pcHash: string): string {
  return `${FREE_KEY_PC_LEDGER_PREFIX}${pcHash}`;
}

export function emailLedgerCode(emailHash: string): string {
  return `${FREE_KEY_EMAIL_LEDGER_PREFIX}${emailHash}`;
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
