import { createFileRoute } from "@tanstack/react-router";

import { pickClientIp } from "@/lib/free-key-model";
import {
  hasValidPublicApiKey,
  licenseLoginSchema,
  performLicenseLogin,
  publicJson,
} from "@/lib/public-auth.server";

export const Route = createFileRoute("/api/public/login")({
  server: {
    handlers: {
      OPTIONS: () =>
        new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type, apikey, Authorization",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Cache-Control": "no-store",
          },
        }),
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
        return publicJson({ success: true, message: "Login validado." });
      },
    },
  },
});
