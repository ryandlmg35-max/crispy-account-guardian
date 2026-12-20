import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type LicenseKeyRow = {
  id: string;
  code: string;
  duration_days: number;
  expires_at: string | null;
  used_at: string | null;
  used_by: string | null;
  revoked_at: string | null;
  created_at: string;
};

type QueryResult<T> = {
  data: T | null;
  error: { code?: string; message?: string } | null;
  count?: number | null;
};

export interface LicenseKeysQuery<T = unknown> extends PromiseLike<QueryResult<T>> {
  select(
    columns?: string,
    options?: { count?: "exact" | "planned" | "estimated"; head?: boolean },
  ): LicenseKeysQuery<T>;
  insert(values: Record<string, unknown> | Record<string, unknown>[]): LicenseKeysQuery<T>;
  update(values: Record<string, unknown>): LicenseKeysQuery<T>;
  delete(): LicenseKeysQuery<T>;
  eq(column: string, value: unknown): LicenseKeysQuery<T>;
  is(column: string, value: unknown): LicenseKeysQuery<T>;
  not(column: string, operator: string, value: unknown): LicenseKeysQuery<T>;
  gt(column: string, value: unknown): LicenseKeysQuery<T>;
  lte(column: string, value: unknown): LicenseKeysQuery<T>;
  ilike(column: string, value: string): LicenseKeysQuery<T>;
  or(filters: string): LicenseKeysQuery<T>;
  order(column: string, options?: { ascending?: boolean }): LicenseKeysQuery<T>;
  range(from: number, to: number): LicenseKeysQuery<T>;
  maybeSingle(): PromiseLike<QueryResult<T>>;
  single(): PromiseLike<QueryResult<T>>;
}

// The generated Supabase Database type only knows the pre-existing tables until
// Lovable Cloud regenerates it. Keep access to license_keys structurally typed.
export function licenseKeysTable<T = unknown>(): LicenseKeysQuery<T> {
  return (supabaseAdmin as unknown as { from(table: string): LicenseKeysQuery<T> }).from(
    "license_keys",
  );
}
