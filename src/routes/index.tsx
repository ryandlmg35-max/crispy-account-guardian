import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/entrar" });
  },
  head: () => ({
    meta: [
      { title: "Crispy License Control" },
      { name: "description", content: "Acesso ao painel administrativo de licenças do Crispy." },
      { property: "og:title", content: "Crispy License Control" },
      {
        property: "og:description",
        content: "Acesso ao painel administrativo de licenças do Crispy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => null,
});
