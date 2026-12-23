import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSetupCreationError } from "./setup-error";

const setupSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(6).max(128),
  setupKey: z.string().min(1).max(256),
});

async function adminExists(): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin;
  const { count, error } = await admin
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("role", "admin");
  if (error) throw new Error("SETUP_STATUS_UNAVAILABLE");
  return (count ?? 0) > 0;
}

export const getSetupStatus = createServerFn({ method: "GET" }).handler(async () => {
  return {
    hasAdmin: await adminExists(),
    setupConfigured: Boolean(process.env["CRISPY_SETUP_KEY"]),
  };
});

export const setupAdmin = createServerFn({ method: "POST" })
  .inputValidator((input) => setupSchema.parse(input))
  .handler(async ({ data }) => {
    const configuredKey = process.env["CRISPY_SETUP_KEY"];
    if (!configuredKey || data.setupKey !== configuredKey) {
      return { ok: false as const, message: "Chave de configuração inválida." };
    }
    if (await adminExists()) {
      return { ok: false as const, message: "O administrador já foi configurado." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin;
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
    });

    if (createError || !created.user) {
      return {
        ok: false as const,
        message: getSetupCreationError(createError?.code),
      };
    }

    const { error: roleError } = await admin.from("user_roles").insert({
      user_id: created.user.id,
      role: "admin",
    });

    if (roleError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return { ok: false as const, message: "O administrador já foi configurado." };
    }

    // Mesmo e-mail e senha funcionam também no login do launcher/painel do cheat.
    try {
      const { hashPassword } = await import("./password.server");
      const emailLower = data.email.trim().toLowerCase();
      const passwordHash = await hashPassword(data.password);
      const existing = await admin
        .from("license_users")
        .select("id")
        .eq("username_normalized", emailLower)
        .maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) {
        const updated = await admin
          .from("license_users")
          .update({ password_hash: passwordHash, is_active: true })
          .eq("id", existing.data.id);
        if (updated.error) throw updated.error;
      } else {
        const inserted = await admin.from("license_users").insert({
          username: data.email.trim(),
          username_normalized: emailLower,
          password_hash: passwordHash,
          product: "crispy",
          is_active: true,
          expires_at: null,
        });
        if (inserted.error) throw inserted.error;
      }
    } catch {
      await admin.from("user_roles").delete().eq("user_id", created.user.id);
      await admin.auth.admin.deleteUser(created.user.id);
      return {
        ok: false as const,
        message: "Não foi possível criar a conta do painel. Tente novamente.",
      };
    }

    return { ok: true as const };
  });
