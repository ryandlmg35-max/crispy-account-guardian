import { AlertTriangle, Check, Download, Gamepad2, LockKeyhole, Play } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AccountOverview } from "@/lib/account-model";
import {
  GAMES,
  LAUNCHER_DOWNLOAD,
  gameIdFromProduct,
  type GameDefinition,
  type GameId,
} from "@/lib/games";

type GameHubProps = {
  account: AccountOverview;
  isAdmin: boolean;
  launchBusy: boolean;
  onGoToDownload: (game: GameId) => void;
  onLaunchR6: () => void;
};

const STATUS_NOTICE = {
  frozen: "Licença congelada — descongele no painel para liberar o jogo.",
  expired: "Licença expirada — resgate uma key para voltar a usar o jogo.",
  inactive: "Conta desativada — fale com o suporte para reativar.",
} as const;

export function GameHub({
  account,
  isAdmin,
  launchBusy,
  onGoToDownload,
  onLaunchR6,
}: GameHubProps) {
  const accountGameId = gameIdFromProduct(account.product) ?? "cs2";
  const blockedReason = account.isFrozen
    ? STATUS_NOTICE.frozen
    : (!account.isActive || account.status === "inactive") && !isAdmin
      ? STATUS_NOTICE.inactive
      : account.status === "expired" && !isAdmin
        ? STATUS_NOTICE.expired
        : null;

  return (
    <div className="space-y-6">
      <section className="glass-panel overflow-hidden p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
            <Gamepad2 className="size-5" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-[-0.03em]">
            <span className="text-shine">Seus cheats</span>
          </h2>
        </div>

        {blockedReason && !isAdmin ? (
          <div className="mt-5 flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-foreground">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
            <div>{blockedReason}</div>
          </div>
        ) : null}

        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          {GAMES.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              unlocked={isAdmin || game.id === accountGameId}
              blocked={Boolean(blockedReason)}
              isAdmin={isAdmin}
              launchBusy={launchBusy}
              onGoToDownload={() => onGoToDownload(game.id)}
              onLaunchR6={onLaunchR6}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function GameCard({
  game,
  unlocked,
  blocked,
  isAdmin,
  launchBusy,
  onGoToDownload,
  onLaunchR6,
}: {
  game: GameDefinition;
  unlocked: boolean;
  blocked: boolean;
  isAdmin: boolean;
  launchBusy: boolean;
  onGoToDownload: () => void;
  onLaunchR6: () => void;
}) {
  const playable = unlocked && (!blocked || isAdmin);
  return (
    <article
      className="game-card flex flex-col"
      data-game={game.id}
      data-locked={unlocked ? "false" : "true"}
    >
      <div className="game-cover" style={{ ["--game-cover" as string]: game.cover }}>
        <span className="game-cover-orb" />
        <span className="game-cover-ring" />
        <span className="game-monogram">{game.shortName}</span>
        <div className="game-cover-meta">
          <span className="game-chip">
            <span className="game-feature-dot" style={{ margin: 0 }} />
            {game.kicker}
          </span>
          <span className="text-2xl font-extrabold tracking-[-0.03em] text-white sm:text-3xl">
            {game.name}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          {unlocked ? (
            <span className="game-chip">
              <Check className="size-3" /> Desbloqueado
            </span>
          ) : (
            <span className="game-chip game-chip-muted">
              <LockKeyhole className="size-3" /> Bloqueado
            </span>
          )}
          <span className="game-chip game-chip-muted">{game.badge}</span>
        </div>

        <p className="text-sm leading-6 text-muted-foreground">{game.tagline}</p>

        <ul className="space-y-2">
          {game.features.map((feature) => (
            <li key={feature} className="flex gap-2.5 text-sm leading-5 text-foreground/85">
              <span className="game-feature-dot mt-2" />
              {feature}
            </li>
          ))}
        </ul>

        <div className="mt-auto flex flex-col gap-2.5 pt-2 sm:flex-row sm:items-center">
          {unlocked ? (
            game.id === "r6" ? (
              <>
                <Button
                  type="button"
                  className="game-cta h-12 min-w-40 px-6 font-bold"
                  data-game="r6"
                  disabled={!playable || launchBusy}
                  onClick={onLaunchR6}
                >
                  <Play className="size-4" />
                  {launchBusy ? "Abrindo..." : "Iniciar R6"}
                </Button>
                <Button asChild variant="outline" className="h-12 font-semibold">
                  <a href={LAUNCHER_DOWNLOAD.href} download={LAUNCHER_DOWNLOAD.fileName}>
                    <Download className="size-4" /> Baixar {LAUNCHER_DOWNLOAD.fileName}
                  </a>
                </Button>
              </>
            ) : (
              <Button
                type="button"
                className="game-cta h-12 min-w-40 px-6 font-bold"
                data-game="cs2"
                disabled={!playable}
                onClick={onGoToDownload}
              >
                <Download className="size-4" /> Baixar Crispy.exe
              </Button>
            )
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled
              className="h-12 min-w-40 px-6 font-semibold"
            >
              <LockKeyhole className="size-4" /> Bloqueado
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
