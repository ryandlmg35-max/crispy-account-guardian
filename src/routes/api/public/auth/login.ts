import { createFileRoute } from "@tanstack/react-router";

import { issueAuthToken } from "@/lib/auth-token.server";
import { pickClientIp } from "@/lib/free-key-model";
import {
  hasValidPublicApiKey,
  licenseLoginSchema,
  performLicenseLogin,
  publicCorsHeaders,
  publicJson,
} from "@/lib/public-auth.server";

export const Route = createFileRoute("/api/public/auth/login")({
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

        const parsed = licenseLoginSchema.safeParse(body);
        if (!parsed.success) {
          return publicJson({ success: false, message: "Dados de login inválidos." }, 400);
        }

        const outcome = await performLicenseLogin(parsed.data, pickClientIp(request.headers));
        if (!outcome.ok) {
          return publicJson({ success: false, message: outcome.message }, outcome.status);
        }

        try {
          const { token, expiresAt } = await issueAuthToken({
            licenseId: outcome.licenseId,
            username: outcome.username,
            hwid: outcome.hwid,
            passwordHash: outcome.passwordHash,
            product: outcome.product,
          });
          return publicJson({ success: true, message: "Login validado.", token, expiresAt });
        } catch {
          return publicJson(
            { success: false, message: "Serviço de autenticação temporariamente indisponível." },
            503,
          );
        }
      },
    },
  },
});
