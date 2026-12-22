import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { resolvePanelManifest } from "@/lib/panel-auth.server";
import { publicCorsHeaders, publicJson } from "@/lib/public-auth.server";

const manifestSchema = z.object({ token: z.string().min(16).max(4096) }).strict();

export const Route = createFileRoute("/api/public/panel/manifest")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: publicCorsHeaders }),
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return publicJson({ ok: false, message: "JSON inválido." }, 400);
        }
        const parsed = manifestSchema.safeParse(body);
        if (!parsed.success) {
          return publicJson({ ok: false, message: "Sessão inválida. Entre novamente." }, 401);
        }
        const outcome = await resolvePanelManifest(parsed.data.token, request.url);
        return publicJson(outcome, outcome.ok ? 200 : outcome.status);
      },
    },
  },
});
