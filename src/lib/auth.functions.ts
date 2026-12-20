import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSetupCreationError } from "./setup-error";

const setupSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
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

    return { ok: true as const };
  });
