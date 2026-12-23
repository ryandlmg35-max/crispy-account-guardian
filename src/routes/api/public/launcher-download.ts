import { createFileRoute } from "@tanstack/react-router";

import { canDownloadLauncher } from "@/lib/account-model";
import { isAllAccessUsername } from "@/lib/panel-access";
import { signedDownloadUrl } from "@/lib/download-gate.server";

export const Route = createFileRoute("/api/public/launcher-download")({
  server: {
    handlers: {
      // O launcher só é liberado para conta com key ativa (grátis ou paga); o botão do
      // painel usa requestLauncherDownload, que devolve o link assinado direto.
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get("token") ?? "";
        const deny = () =>
          new Response(
            JSON.stringify({
              ok: false,
              message:
                "Baixe o CrispyLauncher.exe pelo painel da sua conta com uma key ativa (grátis ou paga).",
            }),
            {
              status: 403,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            },
          );
        if (token.length < 16) return deny();
        const { resolveWebSessionLicense } = await import("@/lib/account.server");
        const session = await resolveWebSessionLicense(token);
        if (!session.ok) return deny();
        const allowed = canDownloadLauncher(
          {
            product: session.license.product,
            is_active: session.license.isActive,
            expires_at: session.license.expiresAt,
          },
          isAllAccessUsername(session.license.username),
          new Date(),
        );
        if (!allowed) return deny();
        const signed = signedDownloadUrl("/downloads/CrispyLauncher.exe", url.origin);
        if (!signed) return deny();
        return new Response(null, {
          status: 302,
          headers: { Location: signed, "Cache-Control": "no-store" },
        });
      },
    },
  },
});
