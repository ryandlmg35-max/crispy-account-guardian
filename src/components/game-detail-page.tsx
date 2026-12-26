import { useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, Gift, QrCode } from "lucide-react";

import { LandingPlanDialog } from "@/components/landing-plan-dialog";
import { StoreFooter, StoreHeader } from "@/components/store-chrome";
import { Button } from "@/components/ui/button";
import {
  planPerDayLabel,
  planPriceLabel,
  planSavingsPercent,
  plansForGame,
  type CrispyPlan,
} from "@/lib/plans";
import { availableStoreGame, findStoreGame, STORE_GAMES, type StoreGame } from "@/lib/store-games";
import { cn } from "@/lib/utils";

type Step = { title: string; text: string };

const CS2_STEPS: Step[] = [
  {
    title: "Escolha o plano e pague via Pix",
    text: "A cobrança do Mercado Pago é gerada na hora. Assim que o pagamento é confirmado, a key CRISPY aparece na página do pedido.",
  },
  {
    title: "Ative a key na sua conta",
    text: "Crie a conta com a key ou entre e resgate na área do cliente. O Counter-Strike 2 fica liberado no launcher.",
  },
  {
    title: "Abra o CrispyLauncher.exe",
    text: "Entre com a sua conta, selecione Counter-Strike 2, escolha a opção Crispy (externa) e deixe o CS2 aberto no menu principal.",
  },
  {
    title: "Clique em Injetar",
    text: "O launcher valida a sessão, baixa o Crispy.exe pelo site e conecta o Crispy ao jogo. O menu fica disponível durante a partida.",
  },
];

const CS2_DEADSTAR_STEPS: Step[] = [
  {
    title: "Ative a key CRISPY",
    text: "A mesma key CRISPY do CS2 libera as duas opções. Crie a conta com a key ou resgate na área do cliente.",
  },
  {
    title: "Abra o CS2 e depois o CrispyLauncher.exe",
    text: "Entre com a sua conta, selecione Counter-Strike 2 e escolha a opção Deadstar na tela do jogo.",
  },
  {
    title: "Clique em Injetar e aceite o UAC",
    text: "O launcher baixa o Deadstar pelo site, confere o SHA-256 do loader, do injetor e da DLL e aceita o UAC para configurar o hosts (deadstar.club) e instalar o certificado local.",
  },
  {
    title: "Faça login no loader e clique em JOGAR",
    text: "O loader do Deadstar abre com o servidor local do launcher já rodando. Digite qualquer key e clique em JOGAR; espere a janela do injetor (SECURE ACCESS) abrir.",
  },
  {
    title: "Clique em LAUNCH no injetor e volte ao jogo",
    text: "O injetor baixa a DLL pelo servidor local e injeta no cs2.exe. O ESP do Deadstar aparece durante a partida; o tutorial completo está no PDF e nas imagens logo abaixo.",
  },
];

const DEADSTAR_GUIDE_IMAGES: Array<{ src: string; alt: string; caption: string }> = [
  {
    src: "/games/deadstar-loader-login.jpg",
    alt: "Tela de login do loader do Deadstar",
    caption: "No loader, digite qualquer key e clique em JOGAR.",
  },
  {
    src: "/games/deadstar-injetor.jpg",
    alt: "Janela SECURE ACCESS do injetor do Deadstar",
    caption: "Na janela do injetor, clique em LAUNCH para injetar a DLL no CS2.",
  },
  {
    src: "/games/deadstar-ingame.jpg",
    alt: "ESP do Deadstar dentro do Counter-Strike 2",
    caption: "Dentro da partida, o ESP mostra caixas, nomes, vida, distância e arma.",
  },
];

const R6_STEPS: Step[] = [
  {
    title: "Garanta sua key R6",
    text: "Escolha um plano acima e pague via Pix, ou use uma key R6-XXXX-XXXX-XXXX. Crie a conta com a key ou entre e resgate na área do cliente — o Rainbow Six Siege fica liberado no launcher.",
  },
  {
    title: "Abra o CrispyLauncher.exe",
    text: "Entre com a sua conta e selecione o Rainbow Six Siege na grade de jogos.",
  },
  {
    title: "Clique em Injetar",
    text: "O launcher abre o R6 direto no menu pelo bypass e conecta o macro. Quando a licença expira, o jogo é fechado automaticamente.",
  },
];

const BLOODSTRIKE_STEPS: Step[] = [
  {
    title: "Garanta sua key BloodStrike",
    text: "Escolha um plano acima e pague via Pix, ou use uma key BS-XXXX-XXXX-XXXX. Crie a conta com a key ou entre e resgate na área do cliente — o BloodStrike fica liberado no launcher.",
  },
  {
    title: "Abra o CrispyLauncher.exe",
    text: "Entre com a sua conta e selecione o BloodStrike na grade de jogos.",
  },
  {
    title: "Clique em Injetar e aceite o administrador",
    text: 'O launcher baixa o BloodStrikePro e o abre como administrador. Uma janela mostra "Aguardando BloodStrike.exe..." — deixe-a aberta.',
  },
  {
    title: "Abra o BloodStrike",
    text: "Assim que o jogo abre, o cheat injeta sozinho. Insert abre/fecha o menu novo estilo Crispy e ESC encerra o programa.",
  },
];

const VALORANT_STEPS: Step[] = [
  {
    title: "Garanta sua key Valorant",
    text: "Escolha um plano acima e pague via Pix, ou use uma key VAL-XXXX-XXXX-XXXX. Crie a conta com a key ou entre e resgate na área do cliente — o Valorant fica liberado no launcher.",
  },
  {
    title: "Prepare o PC para o cheat",
    text: "Desative o antivírus e o Isolamento do núcleo (HVCI) e deixe o Vanguard fechado/offline antes de abrir o launcher.",
  },
  {
    title: "Abra o CrispyLauncher.exe e clique em Injetar",
    text: "Entre com a sua conta e selecione o Valorant. O launcher baixa o valorant_patched.exe pelo site, confere o SHA-256 e abre como administrador já com a key preenchida — clique em entender para acessar o menu.",
  },
  {
    title: "Abra o Valorant e configure o visual",
    text: "Entre no jogo com o cheat aberto e configure a cor dos bonecos (ESP) para roxo.",
  },
];

function GameTop({ game }: { game: StoreGame }) {
  return (
    <section className="pt-8 sm:pt-10">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <Link to="/" className="st-back">
          <ArrowLeft className="size-3.5" /> Todos os jogos
        </Link>

        <div className="mt-6 grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="st-badge st-badge-live">Disponível</span>
            <h1 className="mt-4 text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-5xl">
              {game.name}
            </h1>
            <p className="mt-2 text-sm font-semibold text-primary sm:text-base">{game.tagline}</p>
            <p className="mt-4 max-w-lg text-base leading-7 text-muted-foreground">
              {game.description ??
                `Cheat externo e somente leitura para ${game.name}: lê o jogo e desenha as informações na tela, sem injeção e sem driver.`}
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 px-6 font-bold">
                <a href="#planos">
                  {game.gameId === "cs2" ? "Ver planos" : "Liberar acesso"} <ArrowRight />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-6 font-semibold">
                <Link to="/entrar">Já tenho conta</Link>
              </Button>
            </div>
          </div>

          <div className="st-game-art" style={{ "--accent": game.accent } as CSSProperties}>
            {game.art ? (
              <img
                src={game.art}
                alt={`${game.name} — Crispy`}
                style={{ objectPosition: game.artPosition ?? "center" }}
              />
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function FeaturesPanel({ game }: { game: StoreGame }) {
  if (!game.features?.length) return null;

  return (
    <section className="pt-12">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <p className="st-eyebrow">O que vem no cheat</p>
        <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
          Funções do Crispy {game.short}
        </h2>
        <ul className="st-panel mt-5 grid gap-x-8 gap-y-3 p-6 sm:grid-cols-2">
          {game.features.map((feature) => (
            <li key={feature} className="flex gap-3 text-sm leading-6 text-foreground/90">
              <Check className="mt-1 size-4 shrink-0 text-primary" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function GamePlans({
  game,
  onSelectPlan,
}: {
  game: StoreGame;
  onSelectPlan: (plan: CrispyPlan) => void;
}) {
  if (!game.gameId) return null;
  const plans = plansForGame(game.gameId);
  const isCs2 = game.gameId === "cs2";

  return (
    <section id="planos" className="scroll-mt-24 pt-12">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <p className="st-eyebrow">Planos</p>
        <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
          Planos do Crispy {game.short}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          {isCs2
            ? "Todos os planos liberam o cheat completo. O que muda é só quanto tempo você fica com o acesso."
            : `Planos do ${game.name} com pagamento via Pix. Todos liberam o cheat completo; o que muda é só a duração e o preço.`}
        </p>

        <div
          className={cn(
            "mt-6 grid gap-4",
            plans.length > 3 ? "md:grid-cols-2 xl:grid-cols-3" : "md:grid-cols-3",
          )}
        >
          {plans.map((plan) => {
            const savings = planSavingsPercent(plan);
            return (
              <article
                key={plan.id}
                className="st-plan"
                data-featured={plan.featured ? "true" : "false"}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                      {plan.durationLabel}
                    </div>
                    <h3 className="mt-1 text-xl font-extrabold tracking-[-0.03em]">{plan.name}</h3>
                  </div>
                  {plan.badge ? (
                    <span
                      className={cn(
                        "shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold",
                        plan.featured
                          ? "border-primary/40 bg-primary/15 text-primary"
                          : "border-success/30 bg-success/10 text-success",
                      )}
                    >
                      {plan.badge}
                    </span>
                  ) : null}
                </div>

                <div className="mt-4 text-3xl font-extrabold tracking-[-0.04em]">
                  {planPriceLabel(plan)}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">{planPerDayLabel(plan)}</span>
                  {savings > 0 ? (
                    <span className="rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-[10px] font-bold text-success">
                      -{savings}% vs diário
                    </span>
                  ) : null}
                </div>

                <p className="mt-3 text-sm leading-5 text-muted-foreground">{plan.tagline}</p>

                <ul className="mt-4 space-y-2">
                  {plan.highlights.map((item) => (
                    <li key={item} className="flex gap-2.5 text-sm leading-5 text-foreground/90">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      {item}
                    </li>
                  ))}
                </ul>

                <div className="mt-auto pt-5">
                  <Button
                    type="button"
                    variant={plan.featured ? "default" : "outline"}
                    className="h-11 w-full font-bold"
                    onClick={() => onSelectPlan(plan)}
                  >
                    <QrCode /> Comprar com Pix
                  </Button>
                </div>
              </article>
            );
          })}
        </div>

        <div className="st-panel mt-4 flex flex-col items-start justify-between gap-3 p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
              <Gift className="size-5" />
            </span>
            <div>
              <div className="text-sm font-bold">Ainda não quer comprar? Teste grátis.</div>
              <div className="mt-0.5 text-xs leading-5 text-muted-foreground">
                1 dia grátis no CS2 e 3 horas no R6, no BloodStrike e no Valorant, sem cartão —
                a key de teste sai na criação de conta.
              </div>
            </div>
          </div>
          <Button asChild variant="outline" className="h-10 shrink-0 font-semibold">
            <Link to="/criar-conta">
              <Gift /> Pegar key grátis
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

function KeyAccess({
  keyExample,
  gameName,
  intro,
}: {
  keyExample: string;
  gameName: string;
  intro: string;
}) {
  return (
    <section id="acesso" className="scroll-mt-24 pt-12">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <p className="st-eyebrow">Ativação por key</p>
        <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
          Ativar o Crispy {gameName} com key
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{intro}</p>

        <div className="st-panel mt-6 max-w-2xl p-6">
          <ul className="space-y-3 text-sm leading-6 text-foreground/90">
            <li className="flex gap-3">
              <Check className="mt-1 size-4 shrink-0 text-primary" />
              <span>
                Crie sua conta com a key no formato{" "}
                <span className="font-mono text-xs">{keyExample}</span> — o jogo já fica liberado no
                launcher.
              </span>
            </li>
            <li className="flex gap-3">
              <Check className="mt-1 size-4 shrink-0 text-primary" />
              <span>Já tem conta? Resgate a key na área do cliente.</span>
            </li>
            <li className="flex gap-3">
              <Check className="mt-1 size-4 shrink-0 text-primary" />
              <span>
                Quer testar antes? Na criação de conta você escolhe o jogo e pega uma key grátis: 3
                horas no {gameName}.
              </span>
            </li>
            <li className="flex gap-3">
              <Check className="mt-1 size-4 shrink-0 text-primary" />
              <span>
                Baixe o CrispyLauncher.exe na aba Download da área do cliente, selecione o{" "}
                {gameName} e clique em Injetar.
              </span>
            </li>
          </ul>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="h-11 font-bold">
              <Link to="/criar-conta">
                Criar conta <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-11 font-semibold">
              <Link to="/entrar">Entrar e resgatar key</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function StepsSection({ steps, title }: { steps: Step[]; title: string }) {
  return (
    <section className="py-16">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <p className="st-eyebrow">Como usar</p>
        <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">{title}</h2>

        <div
          className={cn(
            "mt-6 grid gap-4 sm:grid-cols-2",
            steps.length === 3
              ? "lg:grid-cols-3"
              : steps.length === 5
                ? "lg:grid-cols-5"
                : "lg:grid-cols-4",
          )}
        >
          {steps.map((step, index) => (
            <article key={step.title} className="st-step">
              <div className="st-step-num">{String(index + 1).padStart(2, "0")}</div>
              <h3 className="mt-2 text-base font-extrabold tracking-[-0.02em]">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function DeadstarGuide() {
  return (
    <section className="pb-4">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="st-panel p-6 sm:p-8">
          <p className="st-eyebrow">Segunda opção no CS2: Deadstar</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
            Do loader ao ESP no jogo
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            O Crispy externo continua sendo a opção padrão do CS2; o Deadstar é a segunda opção e
            só é usado quando você escolhe Deadstar na tela do CS2 no CrispyLauncher. O launcher
            precisa estar no ar durante o login no loader: é ele que mantém o servidor HTTPS local
            do Deadstar (deadstar.club → 127.0.0.1) respondendo ao loader e ao injetor. Na primeira
            vez, aceite o pedido de administrador (UAC) para gravar o hosts e instalar o
            certificado local. Ao terminar, abra Configurações → Restaurar sistema (Deadstar) no
            CrispyLauncher para remover o hosts, o certificado local e o servidor do Deadstar.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {DEADSTAR_GUIDE_IMAGES.map((image) => (
              <figure key={image.src} className="overflow-hidden rounded-xl border border-border/70 bg-background/60">
                <img
                  src={image.src}
                  alt={image.alt}
                  className="aspect-video w-full object-cover"
                  loading="lazy"
                />
                <figcaption className="p-3 text-xs leading-5 text-muted-foreground">
                  {image.caption}
                </figcaption>
              </figure>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button asChild variant="outline" className="h-11 font-semibold">
              <a href="/games/tutorial-deadstar-cs2.pdf" target="_blank" rel="noreferrer">
                Abrir tutorial em PDF <ArrowRight />
              </a>
            </Button>
            <span className="text-xs leading-5 text-muted-foreground">
              Dicas: desative o antivírus antes de extrair/abrir o loader; use o botão LAUNCH do
              injetor somente com o CS2 já aberto.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function UnavailableGame({ game }: { game: StoreGame | null }) {
  return (
    <div className="st-page">
      <StoreHeader />
      <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <Link to="/" className="st-back">
          <ArrowLeft className="size-3.5" /> Todos os jogos
        </Link>

        <div className="st-panel mt-6 grid overflow-hidden lg:grid-cols-2">
          <div className="relative min-h-56 overflow-hidden bg-[#0d2a52]">
            {game?.character ? (
              <img
                src={game.character}
                alt=""
                className="absolute bottom-0 right-0 h-[96%] w-auto max-w-none object-contain opacity-80 saturate-50"
              />
            ) : game?.art ? (
              <img
                src={game.art}
                alt=""
                className="absolute inset-0 size-full object-cover opacity-70 saturate-50"
                style={{ objectPosition: game.artPosition ?? "center" }}
              />
            ) : null}
          </div>

          <div className="flex flex-col justify-center p-7 sm:p-9">
            <span className="st-badge w-fit">Em breve</span>
            <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
              {game ? game.name : "Jogo não encontrado"}
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {game
                ? "Esse jogo ainda não tem cheat no Crispy. Os jogos disponíveis hoje são Counter-Strike 2, Rainbow Six Siege, BloodStrike e Valorant."
                : "O endereço não corresponde a nenhum jogo da grade. Volte para a lista e escolha um jogo disponível."}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              {STORE_GAMES.filter((item) => item.status === "available" && item.gameId).map(
                (item) => (
                  <Button key={item.id} asChild className="h-11 font-bold">
                    <Link to="/jogo/$gameId" params={{ gameId: item.gameId! }}>
                      Ver {item.short} <ArrowRight />
                    </Link>
                  </Button>
                ),
              )}
              <Button asChild variant="outline" className="h-11 font-semibold">
                <Link to="/">Voltar aos jogos</Link>
              </Button>
            </div>
          </div>
        </div>
      </main>
      <StoreFooter />
    </div>
  );
}

export function GameDetailPage({ gameId }: { gameId: string }) {
  const [selectedPlan, setSelectedPlan] = useState<CrispyPlan | null>(null);
  const game = availableStoreGame(gameId);

  if (!game || !game.gameId) {
    return <UnavailableGame game={findStoreGame(gameId)} />;
  }

  const isCs2 = game.gameId === "cs2";
  const isR6 = game.gameId === "r6";
  const isValorant = game.gameId === "valorant";
  const steps = isCs2
    ? CS2_STEPS
    : isR6
      ? R6_STEPS
      : isValorant
        ? VALORANT_STEPS
        : BLOODSTRIKE_STEPS;

  return (
    <div className="st-page">
      <StoreHeader />

      <main>
        <GameTop game={game} />
        <FeaturesPanel game={game} />
        <GamePlans game={game} onSelectPlan={setSelectedPlan} />
        {isR6 ? (
          <KeyAccess
            keyExample="R6-XXXX-XXXX-XXXX"
            gameName="R6"
            intro="O Rainbow Six Siege também pode ser liberado por uma key R6 na sua conta Crispy."
          />
        ) : isValorant ? (
          <KeyAccess
            keyExample="VAL-XXXX-XXXX-XXXX"
            gameName="Valorant"
            intro="O Valorant também pode ser liberado por uma key VAL na sua conta Crispy."
          />
        ) : !isCs2 ? (
          <KeyAccess
            keyExample="BS-XXXX-XXXX-XXXX"
            gameName="BloodStrike"
            intro="O BloodStrike também pode ser liberado por uma key BS na sua conta Crispy."
          />
        ) : null}
        {isCs2 ? (
          <>
            <StepsSection
              steps={CS2_STEPS}
              title="Crispy (opção externa): da key ao primeiro round"
            />
            <StepsSection
              steps={CS2_DEADSTAR_STEPS}
              title="Deadstar (segunda opção): da key ao primeiro round"
            />
            <DeadstarGuide />
          </>
        ) : (
          <StepsSection steps={steps} title="Da key ao primeiro round" />
        )}
      </main>

      <StoreFooter />

      <LandingPlanDialog plan={selectedPlan} onClose={() => setSelectedPlan(null)} />
    </div>
  );
}
