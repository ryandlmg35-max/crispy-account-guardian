import { createFileRoute } from "@tanstack/react-router";

import { pickClientIp } from "@/lib/free-key-model";
import { panelLoginSchema, performPanelLogin } from "@/lib/panel-auth.server";
import { publicCorsHeaders, publicJson } from "@/lib/public-auth.server";

export const Route = createFileRoute("/api/public/panel/login")({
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
        const parsed = panelLoginSchema.safeParse(body);
        if (!parsed.success) {
          return publicJson({ ok: false, message: "Informe usuário e senha." }, 400);
        }
        const { isLauncherVersionSupported, launcherOutdatedPayload } =
          await import("@/lib/launcher-version");
        if (!isLauncherVersionSupported(parsed.data.launcherVersion)) {
          const outdated = launcherOutdatedPayload(parsed.data.launcherVersion);
          return publicJson(outdated, outdated.status);
        }
        const outcome = await performPanelLogin(parsed.data, pickClientIp(request.headers));
        return publicJson(outcome, outcome.ok ? 200 : outcome.status);
      },
    },
  },
});
