import { createFileRoute } from "@tanstack/react-router";

import { LandingPage } from "@/components/landing-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Crispy | Cheats externos para CS2 e Rainbow Six Siege" },
      {
        name: "description",
        content:
          "Cheats externos e somente leitura para Counter-Strike 2 e Rainbow Six Siege. Escolha seu jogo, veja as funções e os planos com Pix.",
      },
      { property: "og:title", content: "Crispy | Cheats externos para CS2 e Rainbow Six Siege" },
      {
        property: "og:description",
        content:
          "Aimbot, ESP e macros com entrega automática via Pix. Escolha o seu jogo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LandingPage,
});
