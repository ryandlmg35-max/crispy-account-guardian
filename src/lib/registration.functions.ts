import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  isFreeKeyLedgerCode,
  isThreeHourFreeKeyCode,
  keyDurationHours,
} from "./free-key-model";
import {
  gameFromKeyCode,
  KEYLESS_PRODUCT,
  normalizeGameKey,
  productForGame,
  type GameId,
} from "./games";
import type { LicenseKeyRecord } from "./license-key-model";
import { LIFETIME_DURATION_DAYS } from "./plans";

type RegisterWithKeyResult =
  | { ok: true; username: string; expiresAt: string | null; game: GameId | null }
  | { ok: false; message: string };

const registerSchema = z.object({
  key: z.string().trim().max(64).optional(),
  username: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Za-z0-9_.@+-]+$/),
  password: z.string().min(6).max(256),
});

const DUPLICATE_USERNAME_MESSAGE = "Este nome de usuário já está cadastrado. Escolha outro.";

export const registerWithLicenseKey = createServerFn({ method: "POST" })
  .inputValidator((input) => registerSchema.parse(input))
  .handler(async ({ data }): Promise<RegisterWithKeyResult> => {
    const rawKey = (data.key ?? "").trim();
    const hasKey = rawKey.length > 0;
    const normalizedKey = hasKey ? normalizeGameKey(rawKey) : "";
    const [{ licenseKeysTable }, { consumeRateLimit }, { getRequest }, { pickClientIp }] =
      await Promise.all([
        import("./license-keys.server"),
        import("./rate-limit.server"),
        import("@tanstack/react-start/server"),
        import("./free-key-model"),
      ]);
    const ip = pickClientIp(getRequest().headers);
    const ipKey = ip !== "unknown" ? ip : "";
    const [byIp, byKey] = await Promise.all([
      ipKey ? consumeRateLimit("register-ip", ipKey, 10, 600) : Promise.resolve(true),
      hasKey ? consumeRateLimit("register-key", normalizedKey, 10, 600) : Promise.resolve(true),
    ]);
    if (!byIp || !byKey) {
      return {
        ok: false,
        message: "Muitas tentativas de cadastro. Aguarde alguns minutos e tente novamente.",
      };
    }
    if (data.username.trim().toLowerCase() === "principal") {
      return { ok: false, message: "Este nome de usuário não está disponível. Escolha outro." };
    }

    const [{ hashPassword }, { supabaseAdmin }] = await Promise.all([
      import("./password.server"),
      import("@/integrations/supabase/client.server"),
    ]);
    const usernameNormalized = data.username.toLowerCase();

    // O login busca só por username_normalized: impede o mesmo nome em produtos diferentes.
    const existingUsername = await supabaseAdmin
      .from("license_users")
      .select("id")
      .eq("username_normalized", usernameNormalized)
      .limit(1);
    if (existingUsername.error) {
      return { ok: false, message: "Não foi possível criar a conta. Tente novamente." };
    }
    if ((existingUsername.data?.length ?? 0) > 0) {
      return { ok: false, message: DUPLICATE_USERNAME_MESSAGE };
    }

    const passwordHash = await hashPassword(data.password);
    const now = new Date();

    if (!hasKey) {
      const insertResult = await supabaseAdmin
        .from("license_users")
        .insert({
          username: data.username,
          username_normalized: usernameNormalized,
          password_hash: passwordHash,
          product: KEYLESS_PRODUCT,
          is_active: true,
          expires_at: null,
        })
        .select("id")
        .single();
      if (insertResult.error || !insertResult.data) {
        if (insertResult.error?.code === "23505") {
          return { ok: false, message: DUPLICATE_USERNAME_MESSAGE };
        }
        console.error("[register] insert failed", insertResult.error?.code ?? "unknown_error");
        return { ok: false, message: "Não foi possível criar a conta. Tente novamente." };
      }
      return { ok: true, username: data.username, expiresAt: null, game: null };
    }

    const keyResult = await licenseKeysTable<LicenseKeyRecord>()
      .select("id, code, duration_days, expires_at, used_at, used_by, revoked_at, created_at")
      .eq("code", normalizedKey)
      .maybeSingle();

    if (keyResult.error) {
      return { ok: false, message: "Serviço temporariamente indisponível." };
    }
    const licenseKey = keyResult.data;
    if (!licenseKey) {
      return { ok: false, message: "Key inválida ou não encontrada." };
    }
    if (isFreeKeyLedgerCode(licenseKey.code) || licenseKey.code.startsWith("FRZ-")) {
      return { ok: false, message: "Key inválida ou não encontrada." };
    }
    if (licenseKey.revoked_at) {
      return { ok: false, message: "Esta key foi revogada." };
    }
    if (licenseKey.used_at) {
      return { ok: false, message: "Esta key já foi utilizada." };
    }
    if (licenseKey.expires_at && Date.parse(licenseKey.expires_at) <= now.getTime()) {
      return { ok: false, message: "Esta key expirou." };
    }

    const game = gameFromKeyCode(licenseKey.code);
    // Key grátis: prefixo R6H/BSH ou marcador FRL-K gravado no resgate da key gratuita.
    let trialKey = isThreeHourFreeKeyCode(normalizedKey);
    if (!trialKey) {
      try {
        const { trialKeyMarkerCodeFor } = await import("./free-keys.server");
        const marker = await licenseKeysTable<{ code: string }>()
          .select("code")
          .eq("code", trialKeyMarkerCodeFor(normalizedKey))
          .maybeSingle();
        if (marker.error) {
          return { ok: false, message: "Serviço temporariamente indisponível." };
        }
        trialKey = Boolean(marker.data);
      } catch {
        trialKey = false;
      }
    }
    const isLifetimeKey = licenseKey.duration_days >= LIFETIME_DURATION_DAYS;
    const durationHours = keyDurationHours(licenseKey.code, licenseKey.duration_days);
    const expiresAt = isLifetimeKey
      ? null
      : new Date(now.getTime() + durationHours * 60 * 60 * 1000).toISOString();

    const insertResult = await supabaseAdmin
      .from("license_users")
      .insert({
        username: data.username,
        username_normalized: usernameNormalized,
        password_hash: passwordHash,
        product: productForGame(game),
        is_active: true,
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (insertResult.error || !insertResult.data) {
      if (insertResult.error?.code === "23505") {
        return { ok: false, message: DUPLICATE_USERNAME_MESSAGE };
      }
      console.error("[register] insert failed", insertResult.error?.code ?? "unknown_error");
      return { ok: false, message: "Não foi possível criar a conta. Tente novamente." };
    }

    const userId = insertResult.data.id;
    const claimResult = await licenseKeysTable<{ id: string }>()
      .update({ used_at: now.toISOString(), used_by: userId })
      .eq("id", licenseKey.id)
      .is("used_at", null)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();

    if (claimResult.error || !claimResult.data) {
      await supabaseAdmin.from("license_users").delete().eq("id", userId);
      return { ok: false, message: "Não foi possível ativar esta key. Tente novamente." };
    }

    if (trialKey) {
      const { markTrialAccount } = await import("./free-keys.server");
      if (!(await markTrialAccount(userId))) {
        await licenseKeysTable<{ id: string }>()
          .update({ used_at: null, used_by: null })
          .eq("id", licenseKey.id);
        await supabaseAdmin.from("license_users").delete().eq("id", userId);
        return { ok: false, message: "Não foi possível ativar esta key. Tente novamente." };
      }
    }

    return { ok: true, username: data.username, expiresAt, game };
  });
