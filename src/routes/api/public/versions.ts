import { createFileRoute } from "@tanstack/react-router";

import type {
  BloodstrikePanelManifest,
  Cs2PanelManifest,
  FortnitePanelManifest,
  R6PanelManifest,
  ValorantPanelManifest,
} from "@/lib/launcher-ticket.server";
import { buildPanelManifestLive } from "@/lib/launcher-ticket.server";
import { LAUNCHER_DOWNLOAD } from "@/lib/games";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store",
};

/**
 * Versões e hashes atuais dos cheats em produção (já com builds publicados pelo painel).
 * O bot do Discord faz polling aqui para anunciar automaticamente quando um cheat atualiza.
 */
export const Route = createFileRoute("/api/public/versions")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: corsHeaders }),
      GET: async ({ request }) => {
        const [cs2Raw, r6Raw, bsRaw, valRaw, fnRaw] = await Promise.all([
          buildPanelManifestLive("crispy", request.url),
          buildPanelManifestLive("r6", request.url),
          buildPanelManifestLive("bloodstrike", request.url),
          buildPanelManifestLive("valorant", request.url),
          buildPanelManifestLive("fortnite", request.url),
        ]);
        const cs2 = cs2Raw as Cs2PanelManifest;
        const r6 = r6Raw as R6PanelManifest;
        const bs = bsRaw as BloodstrikePanelManifest;
        const val = valRaw as ValorantPanelManifest;
        const fn = fnRaw as FortnitePanelManifest;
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
                version: cs2.cheatVersion,
                sha256: cs2.cheatSha256,
                deadstarVersion: cs2.deadstarVersion,
                deadstarSha256: cs2.deadstarLoaderSha256,
                deadstarInjectorSha256: cs2.deadstarInjectorSha256,
                deadstarDllSha256: cs2.deadstarDllSha256,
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
              valorant: {
                version: val.cheatVersion,
                sha256: val.cheatSha256,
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
