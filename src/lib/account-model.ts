import { isKeylessProduct } from "./games";

export const FREEZE_LIMIT = 3;
export const FREEZE_LEDGER_PREFIX = "FRZ-";
export const WEB_SESSION_HWID = "web-dashboard";
export const WEB_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export type AccountStatus = "active" | "frozen" | "expired" | "inactive";

export type AccountOverview = {
  username: string;
  product: string;
  allGames?: boolean;
  /** Conta com key (grátis ou paga) ativa: única que libera o download do launcher. */
  hasKey: boolean;
  status: AccountStatus;
  isActive: boolean;
  isFrozen: boolean;
  isExpired: boolean;
  frozenSince: string | null;
  freezeCount: number;
  freezeLimit: number;
  remainingFreezes: number;
  expiresAt: string | null;
  hwid: string | null;
  lastLoginAt: string | null;
  lastVersion: string | null;
  loginCount: number;
  createdAt: string;
  serverNow: string;
};

export type ClientLoginResult =
  { ok: true; token: string; expiresAt: number; username: string } | { ok: false; message: string };

export type AccountOverviewResult =
  { ok: true; account: AccountOverview } | { ok: false; message: string; sessionExpired?: boolean };

export type AccountActionResult =
  | { ok: true; message: string; newExpiresAt?: string | null; token?: string; expiresAt?: number }
  | { ok: false; message: string; sessionExpired?: boolean };

export type LauncherDownloadResult =
  { ok: true; url: string } | { ok: false; message: string; sessionExpired?: boolean };

export function freezeLedgerCode(licenseId: string, sequence: number): string {
  return `${FREEZE_LEDGER_PREFIX}${licenseId}-${sequence}`;
}

export function canDownloadLauncher(
  input: { product: string; is_active: boolean; expires_at: string | null },
  allAccess: boolean,
  now: Date,
): boolean {
  if (allAccess) return true;
  if (isKeylessProduct(input.product)) return false;
  if (!input.is_active) return false;
  if (input.expires_at && Date.parse(input.expires_at) <= now.getTime()) return false;
  return true;
}

export function deriveAccountStatus(
  input: { is_active: boolean; expires_at: string | null; frozen: boolean },
  now: Date,
): AccountStatus {
  if (!input.is_active) return "inactive";
  if (input.frozen) return "frozen";
  if (input.expires_at && Date.parse(input.expires_at) <= now.getTime()) return "expired";
  return "active";
}

export function computeUnfrozenExpiry(
  expiresAt: string | null,
  frozenSince: string | null,
  now: Date,
): string | null {
  if (!expiresAt) return null;
  const base = Date.parse(expiresAt);
  const since = frozenSince ? Date.parse(frozenSince) : Number.NaN;
  if (!Number.isFinite(base)) return expiresAt;
  if (!Number.isFinite(since)) return expiresAt;
  const frozenMs = Math.max(0, now.getTime() - since);
  return new Date(base + frozenMs).toISOString();
}

export function computeRedeemedExpiry(
  expiresAt: string | null,
  durationDays: number,
  now: Date,
): string | null {
  if (!expiresAt) return null;
  const current = Date.parse(expiresAt);
  const base = Number.isFinite(current) ? Math.max(current, now.getTime()) : now.getTime();
  return new Date(base + durationDays * 24 * 60 * 60 * 1000).toISOString();
}
