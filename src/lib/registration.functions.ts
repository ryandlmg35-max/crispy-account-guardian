import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { isFreeKeyLedgerCode, keyDurationHours } from "./free-key-model";
import { gameFromKeyCode, normalizeGameKey, productForGame } from "./games";
import type { LicenseKeyRecord } from "./license-key-model";
import { LIFETIME_DURATION_DAYS } from "./plans";

type RegisterWithKeyResult =
  { ok: true; username: string; expiresAt: string | null } | { ok: false; message: string };

const registerSchema = z.object({
  key: z.string().trim().min(8).max(64),
  username: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Za-z0-9_.@+-]+$/),
  password: z.string().min(6).max(256),
});

export const registerWithLicenseKey = createServerFn({ method: "POST" })
  .inputValidator((input) => registerSchema.parse(input))
  .handler(async ({ data }): Promise<RegisterWithKeyResult> => {
    const normalizedKey = normalizeGameKey(data.key);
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
      consumeRateLimit("register-key", normalizedKey, 10, 600),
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
    if (licenseKey.expires_at && Date.parse(licenseKey.expires_at) <= Date.now()) {
      return { ok: false, message: "Esta key expirou." };
    }

    const now = new Date();
    const isLifetimeKey = licenseKey.duration_days >= LIFETIME_DURATION_DAYS;
    const durationHours = keyDurationHours(licenseKey.code, licenseKey.duration_days);
    const expiresAt = isLifetimeKey
      ? null
      : new Date(now.getTime() + durationHours * 60 * 60 * 1000).toISOString();

    const [{ hashPassword }, { supabaseAdmin }] = await Promise.all([
      import("./password.server"),
      import("@/integrations/supabase/client.server"),
    ]);
    const passwordHash = await hashPassword(data.password);

    const insertResult = await supabaseAdmin
      .from("license_users")
      .insert({
        username: data.username,
        username_normalized: data.username.toLowerCase(),
        password_hash: passwordHash,
        product: productForGame(gameFromKeyCode(licenseKey.code)),
        is_active: true,
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (insertResult.error || !insertResult.data) {
      if (insertResult.error?.code === "23505") {
        return { ok: false, message: "Este nome de usuário já está cadastrado. Escolha outro." };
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

    return { ok: true, username: data.username, expiresAt };
  });
