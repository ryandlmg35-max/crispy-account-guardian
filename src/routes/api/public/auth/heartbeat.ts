import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { issueAuthToken, passwordTag, verifyAuthToken } from "@/lib/auth-token.server";
import { WEB_SESSION_HWID } from "@/lib/account-model";
import { getLicenseAccessError } from "@/lib/crispy-login";
import { authProductForProduct } from "@/lib/games";
import { isAllAccessUsername } from "@/lib/panel-access";
import { hasValidPublicApiKey, publicCorsHeaders, publicJson } from "@/lib/public-auth.server";

const heartbeatSchema = z
  .object({
    token: z.string().min(16).max(4096),
    hwid: z.string().trim().min(1).max(256),
    product: z.enum(["crispy", "r6", "bloodstrike"]),
    version: z.string().trim().min(1).max(32),
  })
  .strict();

export const Route = createFileRoute("/api/public/auth/heartbeat")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: publicCorsHeaders }),
      POST: async ({ request }) => {
        if (!hasValidPublicApiKey(request)) {
          return publicJson({ success: false, message: "Chave de API inválida." }, 401);
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return publicJson({ success: false, message: "JSON inválido." }, 400);
        }

        const parsed = heartbeatSchema.safeParse(body);
        if (!parsed.success) {
          return publicJson({ success: false, message: "Sessão inválida." }, 401);
        }
        const input = parsed.data;

        const payload = await verifyAuthToken(input.token);
        if (
          !payload ||
          payload.hwid !== input.hwid ||
          payload.prd !== input.product ||
          payload.hwid === WEB_SESSION_HWID
        ) {
          return publicJson({ success: false, message: "Sessão inválida." }, 401);
        }
        if (payload.exp + 300 < Math.floor(Date.now() / 1000)) {
          return publicJson({ success: false, message: "Sessão expirada." }, 401);
        }

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: license, error } = await supabaseAdmin
            .from("license_users")
            .select("id, username, password_hash, product, hwid, is_active, expires_at")
            .eq("id", payload.sub)
            .maybeSingle();

          if (error) {
            return publicJson(
              { success: false, message: "Serviço temporariamente indisponível." },
              503,
            );
          }
          if (
            !license ||
            payload.phv !== passwordTag(license.password_hash) ||
            (authProductForProduct(license.product) !== input.product &&
              !isAllAccessUsername(license.username))
          ) {
            return publicJson({ success: false, message: "Sessão inválida." }, 401);
          }

          if (!license.is_active) {
            return publicJson(
              { success: false, message: "Conta desativada. Entre em contato com o suporte." },
              403,
            );
          }
          const { isLicenseFrozen } = await import("@/lib/account.server");
          if (await isLicenseFrozen(license.id)) {
            return publicJson(
              {
                success: false,
                message:
                  "Licença congelada. Descongele sua licença no site para voltar a usar o Crispy.",
              },
              403,
            );
          }

          const now = new Date();
          const accessError = getLicenseAccessError(license, input.hwid, now);
          if (accessError) {
            return publicJson({ success: false, message: accessError }, 403);
          }
          if (license.hwid !== input.hwid) {
            return publicJson(
              {
                success: false,
                message: "HWID não autorizado. Solicite a liberação deste computador.",
              },
              403,
            );
          }

          const { token, expiresAt } = await issueAuthToken({
            licenseId: license.id,
            username: license.username,
            hwid: input.hwid,
            passwordHash: license.password_hash,
            product: input.product,
          });
          return publicJson({ success: true, message: "Sessão válida.", token, expiresAt });
        } catch {
          return publicJson(
            { success: false, message: "Serviço temporariamente indisponível." },
            503,
          );
        }
      },
    },
  },
});
