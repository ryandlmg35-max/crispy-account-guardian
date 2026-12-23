import { createFileRoute } from "@tanstack/react-router";

import { panelManifestSchema, resolvePanelManifest } from "@/lib/panel-auth.server";
import { publicCorsHeaders, publicJson } from "@/lib/public-auth.server";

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
        const parsed = panelManifestSchema.safeParse(body);
        if (!parsed.success) {
          return publicJson({ ok: false, message: "Sessão inválida. Entre novamente." }, 401);
        }
        const { isLauncherVersionSupported, launcherOutdatedPayload } =
          await import("@/lib/launcher-version");
        if (!isLauncherVersionSupported(parsed.data.launcherVersion)) {
          const outdated = launcherOutdatedPayload(parsed.data.launcherVersion);
          return publicJson(outdated, outdated.status);
        }
        const outcome = await resolvePanelManifest(
          parsed.data.token,
          request.url,
          parsed.data.game,
        );
        return publicJson(outcome, outcome.ok ? 200 : outcome.status);
      },
    },
  },
});
