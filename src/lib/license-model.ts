export type LicenseStatusFilter = "all" | "active" | "inactive" | "expired" | "expiring";

export type LicenseRecord = {
  id: string;
  username: string;
  product: string;
  hwid: string | null;
  is_active: boolean;
  expires_at: string | null;
  last_login_at: string | null;
  last_version: string | null;
  login_count: number;
  created_at: string;
  updated_at: string;
};

export type DashboardData = {
  licenses: LicenseRecord[];
  total: number;
  page: number;
  pageSize: number;
  stats: { total: number; active: number; inactive: number; expiring: number };
};

export type ActionResult = { ok: true } | { ok: false; message: string };

export function isExpired(expiresAt: string | null, now = Date.now()): boolean {
  return Boolean(expiresAt && new Date(expiresAt).getTime() <= now);
}

export function isExpiringSoon(expiresAt: string | null, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const time = new Date(expiresAt).getTime();
  return time > now && time <= now + 7 * 24 * 60 * 60 * 1000;
}
