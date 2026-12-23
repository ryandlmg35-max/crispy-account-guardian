import { createFileRoute } from "@tanstack/react-router";

import { signedDownloadUrl } from "@/lib/download-gate.server";

export const Route = createFileRoute("/api/public/launcher-download")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = new URL(request.url).origin;
        const signed = signedDownloadUrl("/downloads/CrispyLauncher.exe", origin);
        return new Response(null, {
          status: 302,
          headers: {
            Location: signed ?? "/downloads/CrispyLauncher.exe",
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
