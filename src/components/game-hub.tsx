import { AlertTriangle, Check, Download, Gamepad2, LockKeyhole, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { AccountOverview } from "@/lib/account-model";
import { GAMES, LAUNCHER_DOWNLOAD, gameIdFromProduct, type GameDefinition } from "@/lib/games";
import { cn } from "@/lib/utils";

type GameHubProps = {
  account: AccountOverview;
  isAdmin: boolean;
  launchBusy: boolean;
  onLaunchR6: () => void;
};

const STATUS_NOTICE = {
  frozen: "Licença congelada — descongele no painel para liberar o jogo.",
  expired: "Licença expirada — resgate uma key para voltar a usar o jogo.",
  inactive: "Conta desativada — fale com o suporte para reativar.",
} as const;

export function GameHub({ account, isAdmin, launchBusy, onLaunchR6 }: GameHubProps) {
  const accountGameId = gameIdFromProduct(account.product) ?? "cs2";
  const blockedReason = account.isFrozen
    ? STATUS_NOTICE.frozen
    : (!account.isActive || account.status === "inactive") && !isAdmin
      ? STATUS_NOTICE.inactive
      : account.status === "expired" && !isAdmin
        ? STATUS_NOTICE.expired
        : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <Gamepad2 className="size-5 text-primary" />
        <h2 className="text-xl font-extrabold tracking-[-0.03em]">Seus cheats</h2>
      </div>

      {blockedReason && !isAdmin ? (
        <div className="flex gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>{blockedReason}</div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {GAMES.map((game) => (
          <GameCard
            key={game.id}
            game={game}
            unlocked={isAdmin || Boolean(account.allGames) || game.id === accountGameId}
            blocked={Boolean(blockedReason)}
            isAdmin={isAdmin}
            launchBusy={launchBusy}
            onLaunchR6={onLaunchR6}
          />
        ))}
      </div>
    </div>
  );
}

function GameCard({
  game,
  unlocked,
  blocked,
  isAdmin,
  launchBusy,
  onLaunchR6,
}: {
  game: GameDefinition;
  unlocked: boolean;
  blocked: boolean;
  isAdmin: boolean;
  launchBusy: boolean;
  onLaunchR6: () => void;
}) {
  const playable = unlocked && (!blocked || isAdmin);
  return (
    <article
      className={cn("cl-card flex flex-col p-5 sm:p-6", !unlocked && "opacity-70")}
      data-game={game.id}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
            {game.kicker}
          </p>
          <h3 className="mt-1 text-xl font-extrabold tracking-[-0.03em]">{game.name}</h3>
        </div>
        {unlocked ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-success/35 bg-success/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-success">
            <Check className="size-3" /> Desbloqueado
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
            <LockKeyhole className="size-3" /> Bloqueado
          </span>
        )}
      </div>

      <p className="mt-3 text-sm leading-6 text-muted-foreground">{game.tagline}</p>

      <ul className="mt-4 space-y-2">
        {game.features.map((feature) => (
          <li key={feature} className="flex gap-2.5 text-sm leading-5 text-foreground/85">
            <span className="mt-2 size-1 shrink-0 rounded-full bg-primary" />
            {feature}
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col gap-2.5 pt-5 sm:flex-row sm:items-center">
        {unlocked ? (
          <>
            {game.id === "r6" ? (
              <Button
                type="button"
                className="h-11 px-5 font-bold"
                disabled={!playable || launchBusy}
                onClick={onLaunchR6}
              >
                <Play className="size-4" />
                {launchBusy ? "Abrindo..." : "Iniciar R6"}
              </Button>
            ) : null}
            <Button asChild variant={game.id === "r6" ? "outline" : "default"} className="h-11 px-5 font-bold">
              <a href={LAUNCHER_DOWNLOAD.href} download={LAUNCHER_DOWNLOAD.fileName}>
                <Download className="size-4" /> Baixar {LAUNCHER_DOWNLOAD.fileName}
              </a>
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" disabled className="h-11 px-5 font-semibold">
            <LockKeyhole className="size-4" /> Bloqueado
          </Button>
        )}
      </div>
    </article>
  );
}
