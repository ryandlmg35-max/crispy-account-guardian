import { createFileRoute } from "@tanstack/react-router";

import { LAUNCHER_DOWNLOAD } from "@/lib/games";
import {
  buildBloodstrikeManifest,
  buildFortniteManifest,
  buildLauncherManifest,
  buildPanelManifest,
} from "@/lib/launcher-ticket.server";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store",
};

/**
 * Versões e hashes atuais dos cheats/launcher em produção (sem URLs assinadas).
 * O bot do Discord faz polling aqui para anunciar automaticamente quando um cheat atualiza.
 */
export const Route = createFileRoute("/api/public/versions")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: corsHeaders }),
      GET: async ({ request }) => {
        const cs2 = buildPanelManifest("crispy", request.url);
        const r6 = buildLauncherManifest(request.url);
        const bs = buildBloodstrikeManifest(request.url);
        const fn = buildFortniteManifest(request.url);
        const cs2Manifest = cs2.product === "cs2" ? cs2 : null;
        return Response.json(
          {
            ok: true,
            siteUpdatedAt: LAUNCHER_DOWNLOAD.updatedAt,
            launcher: {
              version: LAUNCHER_DOWNLOAD.version,
              sha256: LAUNCHER_DOWNLOAD.sha256,
              updatedAt: LAUNCHER_DOWNLOAD.updatedAt,
            },
            games: {
              cs2: {
                version: cs2Manifest?.cheatVersion ?? null,
                sha256: cs2Manifest?.cheatSha256 ?? null,
              },
              r6: {
                version: r6.packageVersion,
                sha256: r6.packageSha256,
                bypassSha256: r6.bypassSha256,
              },
              bloodstrike: {
                version: bs.cheatVersion,
                sha256: bs.cheatSha256,
              },
              fortnite: {
                version: fn.packageVersion,
                sha256: fn.driverSha256,
                kduSha256: fn.kduSha256,
                dllSha256: fn.dllSha256,
                loaderSha256: fn.loaderSha256,
                offsetsSha256: fn.offsetsSha256,
                hostSha256: fn.hostSha256,
              },
            },
          },
          { headers: corsHeaders },
        );
      },
    },
  },
});
