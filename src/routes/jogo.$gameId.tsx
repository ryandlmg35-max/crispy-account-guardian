import { createFileRoute } from "@tanstack/react-router";

import { GameDetailPage } from "@/components/game-detail-page";
import { findStoreGame } from "@/lib/store-games";

export const Route = createFileRoute("/jogo/$gameId")({
  head: ({ params }) => {
    const game = findStoreGame(params.gameId);
    const title = game ? `${game.name} | Cheat Crispy` : "Jogo | Crispy";
    const description = game
      ? `Cheat externo e somente leitura para ${game.name}. ${game.status === "available" ? "Veja as funções e os planos." : "Em breve no Crispy."}`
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
