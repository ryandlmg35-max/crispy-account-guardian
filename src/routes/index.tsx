import { createFileRoute } from "@tanstack/react-router";

import { LandingPage } from "@/components/landing-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Crispy | Cheats para CS2, Rainbow Six Siege, BloodStrike e Valorant" },
      {
        name: "description",
        content:
          "Cheats para Counter-Strike 2, Rainbow Six Siege, BloodStrike e Valorant. Escolha seu jogo, veja as funções e os planos com Pix automático e key grátis de teste.",
      },
      {
        property: "og:title",
        content: "Crispy | Cheats para CS2, Rainbow Six Siege, BloodStrike e Valorant",
      },
      {
        property: "og:description",
        content:
          "Aimbot, ESP e macros com entrega automática via Pix e suporte no Discord. Escolha o seu jogo.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LandingPage,
});
