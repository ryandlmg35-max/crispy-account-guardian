import { AlertTriangle, Check, Crown, Gamepad2, LockKeyhole, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { AccountOverview } from "@/lib/account-model";
import { GAMES, gameIdFromProduct, isKeylessProduct, type GameDefinition } from "@/lib/games";
import { cn } from "@/lib/utils";

type GameHubProps = {
  account: AccountOverview;
  isAdmin: boolean;
  launchBusy: boolean;
  onLaunchR6: () => void;
  onOpenDownloads: () => void;
  onOpenPlans: () => void;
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
  onLaunchR6,
  onOpenDownloads,
  onOpenPlans,
}: GameHubProps) {
  const accountGameId = gameIdFromProduct(account.product);
  const accountGame = GAMES.find((game) => game.id === accountGameId);
  const allGames = isAdmin || Boolean(account.allGames);
  const keylessAccount = !isAdmin && !allGames && isKeylessProduct(account.product);
  const blockedReason = keylessAccount
    ? "Sua conta ainda não tem key — resgate uma key grátis ou paga no painel para liberar os jogos."
    : account.isFrozen
      ? STATUS_NOTICE.frozen
      : (!account.isActive || account.status === "inactive") && !isAdmin
        ? STATUS_NOTICE.inactive
        : account.status === "expired" && !isAdmin
          ? STATUS_NOTICE.expired
          : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="size-5 text-primary" />
            <h2 className="text-xl font-extrabold tracking-[-0.03em]">Seus jogos</h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {allGames
              ? "Sua conta tem acesso total a todos os jogos do launcher."
              : keylessAccount
                ? "Sua conta está criada. Resgate uma key para liberar um jogo e o launcher."
                : accountGame
                  ? `Sua conta está liberada para ${accountGame.name}.`
                  : "Confira abaixo qual jogo está liberado para a sua conta."}
          </p>
        </div>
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
            unlocked={allGames || (accountGameId !== null && game.id === accountGameId)}
            blocked={Boolean(blockedReason)}
            isAdmin={isAdmin}
            launchBusy={launchBusy}
            onLaunchR6={onLaunchR6}
            onOpenDownloads={onOpenDownloads}
            onOpenPlans={onOpenPlans}
          />
        ))}
      </div>

      <p className="text-xs leading-5 text-muted-foreground">
        O launcher é o mesmo para todos os jogos: baixe o CrispyLauncher.exe uma única vez na aba{" "}
        <button
          type="button"
          className="cursor-pointer font-semibold text-primary underline decoration-primary/50 underline-offset-2 hover:text-primary/80"
          onClick={onOpenDownloads}
        >
          Download
        </button>
        , entre com a sua conta e escolha o jogo liberado.
      </p>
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
  onOpenDownloads,
  onOpenPlans,
}: {
  game: GameDefinition;
  unlocked: boolean;
  blocked: boolean;
  isAdmin: boolean;
  launchBusy: boolean;
  onLaunchR6: () => void;
  onOpenDownloads: () => void;
  onOpenPlans: () => void;
}) {
  const playable = unlocked && (!blocked || isAdmin);
  return (
    <article
      className={cn(
        "cl-card group relative flex flex-col overflow-hidden",
        unlocked ? "border-primary/25" : "opacity-80",
      )}
      data-game={game.id}
    >
      <div className="relative h-40 w-full overflow-hidden sm:h-44">
        <img
          src={game.art}
          alt={`${game.name} — Crispy`}
          loading="lazy"
          className={cn(
            "h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]",
            !unlocked && "grayscale-[0.45]",
          )}
          style={{ objectPosition: game.artPosition ?? "center" }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07162c] via-[#07162c]/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
          <div className="min-w-0">
            <p
              className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]"
              style={{ color: game.accent }}
            >
              {game.kicker}
            </p>
            <h3 className="mt-0.5 text-2xl font-extrabold leading-none tracking-[-0.03em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]">
              {game.name}
            </h3>
          </div>
          {unlocked ? (
            <span
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.1em] shadow-[0_2px_12px_rgba(0,0,0,0.4)] backdrop-blur-sm"
              style={{
                borderColor: `${game.accent}66`,
                backgroundColor: `${game.accent}26`,
                color: "#ffffff",
              }}
            >
              <Check className="size-3" /> Liberado na sua conta
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-white/80 backdrop-blur-sm">
              <LockKeyhole className="size-3" /> Bloqueado
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="text-sm leading-6 text-muted-foreground">{game.description}</p>

        <ul className="mt-4 space-y-2">
          {game.features.map((feature) => (
            <li key={feature} className="flex gap-2.5 text-sm leading-5 text-foreground/85">
              <span
                className="mt-2 size-1 shrink-0 rounded-full"
                style={{ backgroundColor: game.accent }}
              />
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
              <Button
                type="button"
                variant={game.id === "r6" ? "outline" : "default"}
                className="h-11 px-5 font-bold"
                onClick={onOpenDownloads}
              >
                <Play className="size-4" /> Abrir no launcher
              </Button>
            </>
          ) : (
            <>
              <Button type="button" className="h-11 px-5 font-bold" onClick={onOpenPlans}>
                <Crown className="size-4" /> Ver planos
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-11 px-5 font-semibold"
                onClick={onOpenDownloads}
              >
                <Play className="size-4" /> Abrir no launcher
              </Button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
