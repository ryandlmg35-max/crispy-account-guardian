import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { getLicenseAccessError } from "@/lib/crispy-login";

const loginSchema = z
  .object({
    username: z.string().trim().min(1).max(64),
    password: z.string().min(1).max(256),
    hwid: z.string().trim().min(1).max(256),
    product: z.literal("crispy"),
    version: z.string().trim().min(1).max(32),
  })
  .strict();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, apikey, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

function hasValidApiKey(request: Request): boolean {
  const acceptedKeys = new Set(
    [
      process.env["SUPABASE_PUBLISHABLE_KEY"],
      process.env["SUPABASE_ANON_KEY"],
      process.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    ].filter((key): key is string => Boolean(key)),
  );
  const apiKey = request.headers.get("apikey");
  const authorization = request.headers.get("Authorization");
  return Boolean(apiKey && acceptedKeys.has(apiKey) && authorization === `Bearer ${apiKey}`);
}

export const Route = createFileRoute("/api/public/login")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: corsHeaders }),
      POST: async ({ request }) => {
        if (!hasValidApiKey(request)) {
          return json({ success: false, message: "Chave de API inválida." }, 401);
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json({ success: false, message: "JSON inválido." }, 400);
        }

        const parsed = loginSchema.safeParse(body);
        if (!parsed.success) {
          return json({ success: false, message: "Dados de login inválidos." }, 400);
        }
        const input = parsed.data;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { verifyPassword } = await import("@/lib/password.server");
        const admin = supabaseAdmin;
        const { data: license, error } = await admin
          .from("license_users")
          .select("id, password_hash, hwid, is_active, expires_at, login_count")
          .eq("product", input.product)
          .eq("username_normalized", input.username.toLowerCase())
          .maybeSingle();

        if (error)
          return json({ success: false, message: "Serviço temporariamente indisponível." }, 503);
        if (!license || !(await verifyPassword(input.password, license.password_hash))) {
          return json({ success: false, message: "Usuário ou senha inválidos." });
        }

        const now = new Date();
        const accessError = getLicenseAccessError(license, input.hwid, now);
        if (accessError) return json({ success: false, message: accessError });

        let updateQuery = admin
          .from("license_users")
          .update({
            hwid: license.hwid ?? input.hwid,
            last_login_at: now.toISOString(),
            last_version: input.version,
            login_count: license.login_count + 1,
          })
          .eq("id", license.id);
        if (!license.hwid) updateQuery = updateQuery.is("hwid", null);

        const { data: updated, error: updateError } = await updateQuery
          .select("hwid")
          .maybeSingle();
        if (updateError)
          return json({ success: false, message: "Não foi possível validar o login." }, 503);
        if (!updated || updated.hwid !== input.hwid) {
          return json({
            success: false,
            message: "HWID não autorizado. Solicite a liberação deste computador.",
          });
        }

        return json({ success: true, message: "Login validado." });
      },
    },
  },
});
