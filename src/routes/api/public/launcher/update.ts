import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { canDownloadLauncher } from "@/lib/account-model";
import { signedDownloadUrl } from "@/lib/download-gate.server";
import { isAllAccessUsername } from "@/lib/panel-access";
import { publicJson } from "@/lib/public-auth.server";

const updateSchema = z
  .object({
    token: z.string().min(16).max(4096).optional(),
    launcherVersion: z.string().trim().min(1).max(32).optional(),
  })
  .strict();

/**
 * O launcher travado pede aqui o link assinado do CrispyLauncher.exe novo.
 * Continua exigindo conta com key ativa (grátis ou paga), como o botão do painel.
 */
export const Route = createFileRoute("/api/public/launcher/update")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return publicJson({ ok: false, message: "JSON inválido." }, 400);
        }
        const parsed = updateSchema.safeParse(body);
        if (!parsed.success) {
          return publicJson({ ok: false, message: "Solicitação inválida." }, 400);
        }
        const token = parsed.data.token ?? "";
        if (token.length < 16) {
          return publicJson(
            {
              ok: false,
              message:
                "Entre na sua conta com uma key ativa para baixar o launcher atualizado.",
            },
            403,
          );
        }
        const { resolveWebSessionLicense } = await import("@/lib/account.server");
        const session = await resolveWebSessionLicense(token);
        if (!session.ok) {
          return publicJson(
            {
              ok: false,
              sessionExpired: true,
              message: session.message || "Sessão expirada. Entre novamente no site.",
            },
            403,
          );
        }
        const allowed = canDownloadLauncher(
          {
            product: session.license.product,
            is_active: session.license.isActive,
            expires_at: session.license.expiresAt,
          },
          isAllAccessUsername(session.license.username),
          new Date(),
        );
        if (!allowed) {
          return publicJson(
            {
              ok: false,
              message:
                "Baixe o launcher atualizado com uma key ativa (grátis ou paga).",
            },
            403,
          );
        }
        const url = signedDownloadUrl(
          "/downloads/CrispyLauncher.exe",
          new URL(request.url).origin,
        );
        if (!url) {
          return publicJson(
            { ok: false, message: "Download temporariamente indisponível." },
            503,
          );
        }
        return publicJson({ ok: true, url });
      },
    },
  },
});
