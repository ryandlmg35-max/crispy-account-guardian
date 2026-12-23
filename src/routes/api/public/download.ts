import { createFileRoute } from "@tanstack/react-router";

import { createStorageSignedUrl, verifyDownloadToken } from "@/lib/download-gate.server";
import { publicJson } from "@/lib/public-auth.server";

export const Route = createFileRoute("/api/public/download")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const token = new URL(request.url).searchParams.get("token") ?? "";
        const verified = verifyDownloadToken(token);
        if (!verified.ok) {
          return publicJson(
            { ok: false, message: "Link de download inválido ou expirado." },
            verified.status,
          );
        }
        const objectPath = verified.path.replace(/^\/?downloads\//, "");
        const signed = await createStorageSignedUrl(objectPath);
        if (!signed.ok) {
          return publicJson({ ok: false, message: "Download temporariamente indisponível." }, 503);
        }
        return new Response(null, {
          status: 302,
          headers: { Location: signed.url, "Cache-Control": "no-store" },
        });
      },
    },
  },
});
