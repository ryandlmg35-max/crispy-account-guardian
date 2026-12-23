import { createFileRoute } from "@tanstack/react-router";

import { LAUNCHER_DOWNLOAD } from "@/lib/games";
import {
  isLauncherVersionSupported,
  LAUNCHER_UPDATE_MESSAGE,
  minLauncherVersion,
} from "@/lib/launcher-version";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store",
};

/**
 * O CrispyLauncher consulta esta rota ao abrir e informa a própria versão.
 * Versão antiga recebe `updateRequired: true` e a UI trava pedindo o download do novo launcher.
 */
export const Route = createFileRoute("/api/public/launcher/version")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: corsHeaders }),
      GET: ({ request }) => {
        const version = new URL(request.url).searchParams.get("version");
        const updateRequired = !isLauncherVersionSupported(version);
        return Response.json(
          {
            ok: true,
            version: LAUNCHER_DOWNLOAD.version,
            minVersion: minLauncherVersion(),
            sha256: LAUNCHER_DOWNLOAD.sha256,
            updatedAt: LAUNCHER_DOWNLOAD.updatedAt,
            updateRequired,
            ...(updateRequired ? { message: LAUNCHER_UPDATE_MESSAGE } : {}),
            downloadUrl: "/api/public/launcher-download",
            siteUrl: "/",
          },
          { headers: corsHeaders },
        );
      },
    },
  },
});
