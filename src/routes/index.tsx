import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/entrar" });
  },
  head: () => ({
    meta: [
      { title: "Crispy | Account Guardian" },
      {
        name: "description",
        content: "Área do cliente e acesso ao Crispy Account Guardian.",
      },
      { property: "og:title", content: "Crispy | Account Guardian" },
      {
        property: "og:description",
        content: "Área do cliente e acesso ao Crispy Account Guardian.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => null,
});
