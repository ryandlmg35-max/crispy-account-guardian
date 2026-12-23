import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { TablesUpdate } from "@/integrations/supabase/types";
import { requireSupabaseAdmin } from "./auth-middleware";
import { productForGame, type GameId } from "./games";
import type { ActionResult, DashboardData } from "./license-model";

const PAGE_SIZE = 10;
const LIST_COLUMNS =
  "id, username, product, hwid, is_active, expires_at, last_login_at, last_version, login_count, created_at, updated_at";

const dashboardSchema = z.object({
  query: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "inactive", "expired", "expiring"]).default("all"),
  page: z.number().int().min(1).default(1),
});

const licenseFields = {
  username: z.string().trim().min(1).max(64),
  expiresAt: z.string().datetime().nullable(),
  isActive: z.boolean(),
};

const createSchema = z.object({
  ...licenseFields,
  game: z.enum(["cs2", "r6", "bloodstrike", "valorant"]).default("cs2"),
  password: z.string().min(6).max(256),
});

const updateSchema = z.object({
  id: z.string().uuid(),
  ...licenseFields,
  password: z.string().min(6).max(256).optional(),
});

const idSchema = z.object({ id: z.string().uuid() });
const activeSchema = idSchema.extend({ active: z.boolean() });

function writeError(error: { code?: string } | null): ActionResult {
  if (error?.code === "23505")
    return { ok: false, message: "Este nome de usuário já está cadastrado." };
  return { ok: false, message: "Não foi possível salvar. Revise os dados e tente novamente." };
}

export const getDashboardData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => dashboardSchema.parse(input))
  .handler(async ({ context, data }): Promise<DashboardData> => {
    const now = new Date();
    const nowIso = now.toISOString();
    const weekIso = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const from = (data.page - 1) * PAGE_SIZE;

    let listQuery = context.supabase
      .from("license_users")
      .select(LIST_COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + PAGE_SIZE - 1);

    if (data.query) {
      const escaped = data.query.replace(/[\\%_]/g, (character) => `\\${character}`);
      listQuery = listQuery.ilike("username", `%${escaped}%`);
    }

    if (data.status === "active") {
      listQuery = listQuery.eq("is_active", true).or(`expires_at.is.null,expires_at.gt.${nowIso}`);
    } else if (data.status === "inactive") {
      listQuery = listQuery.eq("is_active", false);
    } else if (data.status === "expired") {
      listQuery = listQuery.lte("expires_at", nowIso);
    } else if (data.status === "expiring") {
      listQuery = listQuery
        .eq("is_active", true)
        .gt("expires_at", nowIso)
        .lte("expires_at", weekIso);
    }

    const countQuery = () =>
      context.supabase.from("license_users").select("id", { count: "exact", head: true });

    const [listResult, totalResult, activeResult, inactiveResult, expiringResult] =
      await Promise.all([
        listQuery,
        countQuery(),
        countQuery().eq("is_active", true).or(`expires_at.is.null,expires_at.gt.${nowIso}`),
        countQuery().eq("is_active", false),
        countQuery().eq("is_active", true).gt("expires_at", nowIso).lte("expires_at", weekIso),
      ]);

    if (
      listResult.error ||
      totalResult.error ||
      activeResult.error ||
      inactiveResult.error ||
      expiringResult.error
    ) {
      throw new Error("LICENSES_UNAVAILABLE");
    }

    return {
      licenses: listResult.data ?? [],
      total: listResult.count ?? 0,
      page: data.page,
      pageSize: PAGE_SIZE,
      stats: {
        total: totalResult.count ?? 0,
        active: activeResult.count ?? 0,
        inactive: inactiveResult.count ?? 0,
        expiring: expiringResult.count ?? 0,
      },
    };
  });

export const createLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => createSchema.parse(input))
  .handler(async ({ context, data }): Promise<ActionResult> => {
    const { hashPassword } = await import("./password.server");
    const passwordHash = await hashPassword(data.password);
    const { error } = await context.supabase.from("license_users").insert({
      username: data.username,
      username_normalized: data.username.toLowerCase(),
      password_hash: passwordHash,
      product: productForGame(data.game as GameId),
      expires_at: data.expiresAt,
      is_active: data.isActive,
    });
    return error ? writeError(error) : { ok: true };
  });

export const updateLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => updateSchema.parse(input))
  .handler(async ({ context, data }): Promise<ActionResult> => {
    const update: TablesUpdate<"license_users"> = {
      username: data.username,
      username_normalized: data.username.toLowerCase(),
      expires_at: data.expiresAt,
      is_active: data.isActive,
    };
    if (data.password) {
      const { hashPassword } = await import("./password.server");
      update.password_hash = await hashPassword(data.password);
    }
    const { error } = await context.supabase.from("license_users").update(update).eq("id", data.id);
    return error ? writeError(error) : { ok: true };
  });

export const setLicenseActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => activeSchema.parse(input))
  .handler(async ({ context, data }): Promise<ActionResult> => {
    const { error } = await context.supabase
      .from("license_users")
      .update({ is_active: data.active })
      .eq("id", data.id);
    return error ? writeError(error) : { ok: true };
  });

export const resetLicenseHwid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ context, data }): Promise<ActionResult> => {
    const { error } = await context.supabase
      .from("license_users")
      .update({ hwid: null })
      .eq("id", data.id);
    return error ? writeError(error) : { ok: true };
  });
