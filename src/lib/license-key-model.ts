export type LicenseKeyRecord = {
  id: string;
  code: string;
  duration_days: number;
  expires_at: string | null;
  used_at: string | null;
  used_by: string | null;
  used_by_username: string | null;
  revoked_at: string | null;
  created_at: string;
};

export type LicenseKeyStatusFilter = "all" | "available" | "used" | "expired" | "revoked";

export type LicenseKeyDashboardData = {
  keys: LicenseKeyRecord[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    total: number;
    available: number;
    used: number;
    expired: number;
    revoked: number;
  };
};

export type KeyActionResult = { ok: true; keys?: string[] } | { ok: false; message: string };

export type RegisterWithKeyResult =
  { ok: true; username: string; expiresAt: string } | { ok: false; message: string };

export type LicenseKeyStatus = "available" | "used" | "expired" | "revoked";

const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const KEY_PREFIX = "CRISPY";
const KEY_BODY_LENGTH = 12;

export function normalizeLicenseKey(raw: string): string {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!compact.startsWith(KEY_PREFIX)) return compact;
  const body = compact.slice(KEY_PREFIX.length);
  if (body.length !== KEY_BODY_LENGTH) return compact;
  return `${KEY_PREFIX}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

export function generateLicenseKeyCode(): string {
  const bytes = new Uint8Array(KEY_BODY_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  let body = "";
  for (let index = 0; index < bytes.length; index += 1) {
    body += KEY_ALPHABET.charAt((bytes[index] ?? 0) & 31);
  }
  return `${KEY_PREFIX}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

export function isLicenseKeyExpired(expiresAt: string | null, now = Date.now()): boolean {
  return Boolean(expiresAt && new Date(expiresAt).getTime() <= now);
}

export function licenseKeyStatus(
  key: Pick<LicenseKeyRecord, "used_at" | "revoked_at" | "expires_at">,
  now = Date.now(),
): LicenseKeyStatus {
  if (key.revoked_at) return "revoked";
  if (key.used_at) return "used";
  if (isLicenseKeyExpired(key.expires_at, now)) return "expired";
  return "available";
}

export function formatDurationDays(days: number): string {
  return days === 1 ? "1 dia" : `${days} dias`;
}
