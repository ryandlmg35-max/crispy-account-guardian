import { createFileRoute } from "@tanstack/react-router";

import { issuePanelCs2Session, panelSessionSchema } from "@/lib/panel-auth.server";
import { publicCorsHeaders, publicJson } from "@/lib/public-auth.server";

export const Route = createFileRoute("/api/public/panel/session")({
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
        const parsed = panelSessionSchema.safeParse(body);
        if (!parsed.success) {
          return publicJson({ ok: false, message: "Sessão inválida. Entre novamente." }, 401);
        }
        const { isLauncherVersionSupported, launcherOutdatedPayload } =
          await import("@/lib/launcher-version");
        if (!isLauncherVersionSupported(parsed.data.launcherVersion)) {
          const outdated = launcherOutdatedPayload(parsed.data.launcherVersion);
          return publicJson(outdated, outdated.status);
        }
        const outcome = await issuePanelCs2Session(parsed.data.token, parsed.data.hwid);
        return publicJson(outcome, outcome.ok ? 200 : outcome.status);
      },
    },
  },
});
