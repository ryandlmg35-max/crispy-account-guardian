export type FreeKeyClaimResult =
  { ok: true; key: string; durationDays: number } | { ok: false; message: string };

export const FREE_KEY_DURATION_DAYS = 1;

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
