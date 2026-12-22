import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Gamepad2,
  LoaderCircle,
  LockKeyhole,
  Play,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type { AccountOverview } from "@/lib/account-model";
import { CRISPY_APP, GAMES, gameIdFromProduct, type GameDefinition } from "@/lib/games";

type GameHubProps = {
  account: AccountOverview;
  isAdmin: boolean;
  launchBusy: boolean;
  onLaunch: () => void;
  copiedHash: boolean;
  onCopyHash: () => void;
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
  onLaunch,
  copiedHash,
  onCopyHash,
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

        <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-primary/25 bg-primary/[0.07] p-4 sm:p-5 lg:flex-row lg:items-center">
          <span className="block size-16 shrink-0 overflow-hidden rounded-[30%] shadow-[0_0_30px_oklch(0.66_0.2_258_/_0.32)] ring-1 ring-primary/35">
            <img
              src="/crispy-logo.png"
              alt="Crispy"
              width={64}
              height={64}
              className="size-full scale-[1.08] object-cover"
            />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
              Crispy global
            </p>
            <h3 className="mt-0.5 text-xl font-extrabold tracking-[-0.03em]">
              {CRISPY_APP.fileName}
            </h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Um app, dois cheats: Counter-Strike 2 e Rainbow Six Siege.
            </p>
          </div>
          <Button asChild className="h-12 shrink-0 px-6 font-bold">
            <a href={CRISPY_APP.href} download={CRISPY_APP.fileName}>
              <Download className="size-4" /> Baixar Crispy
            </a>
          </Button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          <span>v{CRISPY_APP.version}</span>
          <span aria-hidden>·</span>
          <span>{CRISPY_APP.sizeLabel}</span>
          <span aria-hidden>·</span>
          <span>Atualizado em {formatAppDate(CRISPY_APP.updatedAt)}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto h-7 px-2 text-[10px]"
            onClick={onCopyHash}
          >
            {copiedHash ? <Check className="text-primary" /> : <Copy />} SHA-256
          </Button>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          {GAMES.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              unlocked={isAdmin || game.id === accountGameId}
              blocked={Boolean(blockedReason)}
              isAdmin={isAdmin}
              launchBusy={launchBusy}
              onLaunch={onLaunch}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

function formatAppDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(date);
}

function GameCard({
  game,
  unlocked,
  blocked,
  isAdmin,
  launchBusy,
  onLaunch,
}: {
  game: GameDefinition;
  unlocked: boolean;
  blocked: boolean;
  isAdmin: boolean;
  launchBusy: boolean;
  onLaunch: () => void;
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

        <div className="mt-auto flex flex-col gap-2 pt-2">
          {unlocked ? (
            isAdmin ? (
              <Button asChild variant="outline" className="h-12 w-full font-semibold">
                <a href={CRISPY_APP.href} download={CRISPY_APP.fileName}>
                  <Download className="size-4" /> Baixar Crispy
                </a>
              </Button>
            ) : (
              <Button
                type="button"
                className="game-cta h-12 w-full font-bold"
                data-game={game.id}
                disabled={!playable || launchBusy}
                onClick={onLaunch}
              >
                {launchBusy ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Play className="size-4" />
                )}
                {launchBusy ? "Abrindo..." : `Iniciar ${game.shortName}`}
              </Button>
            )
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled
                className="h-12 w-full font-semibold"
              >
                <LockKeyhole className="size-4" /> Bloqueado
              </Button>
              <p className="text-center text-xs text-muted-foreground">{game.lockedHint}</p>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
