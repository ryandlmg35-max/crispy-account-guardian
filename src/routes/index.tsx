import { createFileRoute } from "@tanstack/react-router";

import { LandingPage } from "@/components/landing-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Crispy | Cheat externo para CS2 e Rainbow Six Siege" },
      {
        name: "description",
        content:
          "Crispy é o cheat externo 100% somente leitura para Counter-Strike 2 e Rainbow Six Siege. Launcher unificado, planos diário, semanal e mensal com Pix automático e 1 dia grátis por PC.",
      },
      { property: "og:title", content: "Crispy | Cheat externo para CS2 e Rainbow Six Siege" },
      {
        property: "og:description",
        content:
          "Aimbot, ESP e macro em um launcher único. Licença protegida por HWID, entrega automática via Pix e 1 dia grátis por PC.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LandingPage,
});
