import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAdmin } from "./auth-middleware";
import {
  generateLicenseKeyCode,
  normalizeLicenseKey,
  type KeyActionResult,
  type LicenseKeyDashboardData,
  type LicenseKeyRecord,
  type LicenseKeyStatusFilter,
} from "./license-key-model";
import type { LicenseKeyRow } from "./license-keys.server";

const PAGE_SIZE = 10;

const keyDashboardSchema = z.object({
  query: z.string().trim().max(64).default(""),
  status: z.enum(["all", "available", "used", "expired", "revoked"]).default("all"),
  page: z.number().int().min(1).default(1),
});

const generateKeysSchema = z.object({
  durationDays: z.number().int().min(1).max(3650),
  expiresAt: z.string().datetime().nullable(),
  quantity: z.number().int().min(1).max(50),
});

const keyIdSchema = z.object({ id: z.string().uuid() });

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function searchTerm(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  const normalized = normalizeLicenseKey(trimmed);
  return normalized.length === 21 ? normalized : trimmed;
}

export const getKeysDashboardData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => keyDashboardSchema.parse(input))
  .handler(async ({ data }): Promise<LicenseKeyDashboardData> => {
    const { licenseKeysTable } = await import("./license-keys.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const now = new Date();
    const nowIso = now.toISOString();
    const page = Math.max(1, data.page);
    const from = (page - 1) * PAGE_SIZE;
    const status = data.status as LicenseKeyStatusFilter;

    let listQuery = licenseKeysTable<LicenseKeyRow[]>()
      .select("id, code, duration_days, expires_at, used_at, used_by, revoked_at, created_at", {
        count: "exact",
      })
      .not("code", "ilike", "FRZ-%")
      .not("code", "ilike", "FRL-%")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (data.query) {
      const term = escapeLike(searchTerm(data.query));
      listQuery = listQuery.ilike("code", `%${term}%`);
    }

    if (status === "available") {
      listQuery = listQuery
        .is("used_at", null)
        .is("revoked_at", null)
        .or(`expires_at.is.null,expires_at.gt.${nowIso}`);
    } else if (status === "used") {
      listQuery = listQuery.not("used_at", "is", null);
    } else if (status === "expired") {
      listQuery = listQuery.is("used_at", null).is("revoked_at", null).lte("expires_at", nowIso);
    } else if (status === "revoked") {
      listQuery = listQuery.not("revoked_at", "is", null);
    }

    const countQuery = () =>
      licenseKeysTable<null>()
        .select("id", { count: "exact", head: true })
        .not("code", "ilike", "FRZ-%")
        .not("code", "ilike", "FRL-%");

    const [listResult, totalResult, availableResult, usedResult, expiredResult, revokedResult] =
      await Promise.all([
        listQuery,
        countQuery(),
        countQuery()
          .is("used_at", null)
          .is("revoked_at", null)
          .or(`expires_at.is.null,expires_at.gt.${nowIso}`),
        countQuery().not("used_at", "is", null),
        countQuery().is("used_at", null).is("revoked_at", null).lte("expires_at", nowIso),
        countQuery().not("revoked_at", "is", null),
      ]);

    if (
      listResult.error ||
      totalResult.error ||
      availableResult.error ||
      usedResult.error ||
      expiredResult.error ||
      revokedResult.error
    ) {
      throw new Error("KEYS_UNAVAILABLE");
    }

    const rows = (listResult.data ?? []) as LicenseKeyRow[];
    const usedIds = Array.from(
      new Set(rows.map((row) => row.used_by).filter((value): value is string => Boolean(value))),
    );
    const usernames = new Map<string, string>();
    if (usedIds.length > 0) {
      const { data: users, error: usersError } = await supabaseAdmin
        .from("license_users")
        .select("id, username")
        .in("id", usedIds);
      if (usersError) throw new Error("KEYS_UNAVAILABLE");
      for (const user of users ?? []) {
        usernames.set(user.id, user.username);
      }
    }

    const keys: LicenseKeyRecord[] = rows.map((row) => ({
      ...row,
      used_by_username: row.used_by ? (usernames.get(row.used_by) ?? null) : null,
    }));

    return {
      keys,
      total: totalResult.count ?? 0,
      page,
      pageSize: PAGE_SIZE,
      stats: {
        total: totalResult.count ?? 0,
        available: availableResult.count ?? 0,
        used: usedResult.count ?? 0,
        expired: expiredResult.count ?? 0,
        revoked: revokedResult.count ?? 0,
      },
    };
  });

export const createLicenseKeys = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => generateKeysSchema.parse(input))
  .handler(async ({ data }): Promise<KeyActionResult> => {
    if (data.expiresAt && Date.parse(data.expiresAt) <= Date.now()) {
      return { ok: false, message: "A validade da key precisa estar no futuro." };
    }

    const { licenseKeysTable } = await import("./license-keys.server");
    const generated: string[] = [];

    for (let attempt = 0; attempt < 3 && generated.length < data.quantity; attempt += 1) {
      const remaining = data.quantity - generated.length;
      const rows = Array.from({ length: remaining }, () => ({
        code: generateLicenseKeyCode(),
        duration_days: data.durationDays,
        expires_at: data.expiresAt,
      }));
      const { data: inserted, error } = await licenseKeysTable<Array<{ code: string }>>()
        .insert(rows)
        .select("code");
      if (error) {
        if (error.code === "23505") continue;
        return { ok: false, message: "Não foi possível gerar as keys. Tente novamente." };
      }
      for (const row of inserted ?? []) generated.push(row.code);
    }

    if (generated.length !== data.quantity) {
      return {
        ok: false,
        message: "Não foi possível gerar todas as keys. Tente novamente.",
      };
    }
    return { ok: true, keys: generated };
  });

export const revokeLicenseKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => keyIdSchema.parse(input))
  .handler(async ({ data }): Promise<KeyActionResult> => {
    const { licenseKeysTable } = await import("./license-keys.server");
    const { data: updated, error } = await licenseKeysTable<{ id: string }>()
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .is("used_at", null)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();

    if (error) return { ok: false, message: "Não foi possível revogar a key. Tente novamente." };
    if (!updated) return { ok: false, message: "Esta key já foi utilizada ou revogada." };
    return { ok: true };
  });
