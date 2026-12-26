import { createFileRoute } from "@tanstack/react-router";

import { GameDetailPage } from "@/components/game-detail-page";
import { findStoreGame } from "@/lib/store-games";

export const Route = createFileRoute("/jogo/$gameId")({
  head: ({ params }) => {
    const game = findStoreGame(params.gameId);
    const title = game ? `${game.name} | Cheat Crispy` : "Jogo | Crispy";
    const description = game
      ? game.gameId === "cs2"
        ? "Deadstar no Counter-Strike 2: ESP, aimbot, tutorial e planos. O CrispyLauncher baixa, confere o SHA-256 e configura tudo para você."
        : `Cheat para ${game.name} no Crispy. ${game.status === "available" ? "Veja as funções, o tutorial e os planos." : "Em breve no Crispy."}`
      : "Jogos com cheat no Crispy.";

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: GameDetailRoute,
});

function GameDetailRoute() {
  const { gameId } = Route.useParams();
  return <GameDetailPage gameId={gameId} />;
}
