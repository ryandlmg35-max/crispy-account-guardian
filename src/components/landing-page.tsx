import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { StoreFooter, StoreHeader } from "@/components/store-chrome";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { STORE_GAMES, type StoreGame } from "@/lib/store-games";

const HOME_FAQ = [
  {
    question: "O que é o Crispy?",
    answer:
      "É uma suíte de cheats para jogos competitivos no PC. CS2 e Rainbow Six Siege são externos e somente leitura, sem injetar código e sem driver. O BloodStrike usa um executável próprio que abre como administrador e injeta quando o jogo abre.",
  },
  {
    question: "Quais jogos têm cheat hoje?",
    answer:
      "Counter-Strike 2, Rainbow Six Siege e BloodStrike já estão disponíveis. Os demais jogos da grade aparecem como em breve.",
  },
  {
    question: "Como compro o cheat?",
    answer:
      "Abra um jogo disponível, escolha o plano e pague via Pix. A key aparece na página do pedido assim que o pagamento é confirmado.",
  },
  {
    question: "O cheat é indetectável?",
    answer:
      "Nenhum cheat é 100% indetectável. O Crispy é externo e somente leitura — sem injeção, sem driver e sem escrever na memória do jogo — mas o uso é por sua conta e risco.",
  },
  {
    question: "Posso testar antes de comprar?",
    answer:
      "Sim. Na criação de conta você escolhe o jogo e libera uma key grátis por computador, sem cartão e sem assinatura: 1 dia no CS2 e 3 horas no Rainbow Six Siege e no BloodStrike.",
  },
  {
    question: "Como ativo a key?",
    answer:
      "Crie sua conta com a key ou resgate na área do cliente. O jogo correspondente fica liberado no launcher para você jogar.",
  },
];

function GameCard({ game }: { game: StoreGame }) {
  const available = game.status === "available";

  const media = (
    <>
      <div className="st-card-media" style={{ background: game.gradient }}>
        {game.art ? (
          <img
            src={game.art}
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="st-card-art"
            style={{ objectPosition: game.artPosition ?? "center" }}
          />
        ) : null}
        {game.character ? (
          <img
            src={game.character}
            alt=""
            aria-hidden="true"
            loading="lazy"
            className="st-card-char"
          />
        ) : null}
      </div>
      <div className="st-card-shade" />
      <div className="st-card-body">
        <div className="flex items-start justify-between gap-2">
          <span className={available ? "st-badge st-badge-live" : "st-badge"}>
            {available ? "Disponível" : "Em breve"}
          </span>
          <span className="st-card-short">{game.short}</span>
        </div>
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <h3 className="st-card-name">{game.name}</h3>
            {available ? <p className="st-card-tag">{game.tagline}</p> : null}
          </div>
          {available ? (
            <span className="st-card-go" aria-hidden="true">
              <ArrowRight className="size-4" />
            </span>
          ) : null}
        </div>
      </div>
    </>
  );

  if (!available || !game.gameId) {
    return (
      <article
        className="st-card"
        data-status="soon"
        style={{ "--accent": game.accent } as CSSProperties}
      >
        {media}
      </article>
    );
  }

  return (
    <Link
      to="/jogo/$gameId"
      params={{ gameId: game.gameId }}
      className="st-card"
      data-status="available"
      style={{ "--accent": game.accent } as CSSProperties}
    >
      {media}
    </Link>
  );
}

export function LandingPage() {
  return (
    <div className="st-page">
      <StoreHeader />

      <main>
        <section className="st-hero">
          <div className="mx-auto max-w-3xl px-5 text-center sm:px-8">
            <p className="st-eyebrow">Cheats externos para PC</p>
            <h1 className="mt-4 text-balance text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
              O cheat certo para <span className="text-shine">cada partida.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-muted-foreground">
              Aimbot, ESP e macros direto ao ponto. Escolha o seu jogo para ver o cheat e os planos.
            </p>
            <div className="mt-8 flex justify-center">
              <Button asChild size="lg" className="h-12 px-7 font-bold">
                <a href="#jogos">
                  Escolher jogo <ArrowRight />
                </a>
              </Button>
            </div>
          </div>
        </section>

        <section id="jogos" className="scroll-mt-24 pb-16 pt-4 sm:pb-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="st-eyebrow">Jogos</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                  Escolha seu jogo
                </h2>
              </div>
              <p className="text-sm text-muted-foreground">
                Clique em um jogo disponível para ver o cheat e os planos.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {STORE_GAMES.map((game) => (
                <GameCard key={game.id} game={game} />
              ))}
            </div>
          </div>
        </section>

        <section id="faq" className="scroll-mt-24 border-t border-white/8 py-16">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="st-eyebrow">Perguntas frequentes</p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                Dúvidas rápidas
              </h2>
            </div>

            <Accordion type="single" collapsible className="space-y-3">
              {HOME_FAQ.map((item, index) => (
                <AccordionItem
                  key={item.question}
                  value={`home-faq-${index}`}
                  className="overflow-hidden rounded-xl border border-white/10 bg-[#0a2140] px-0 data-[state=open]:border-primary/45"
                >
                  <AccordionTrigger className="px-5 py-4 text-left text-sm font-bold hover:no-underline sm:text-base">
                    {item.question}
                  </AccordionTrigger>
                  <AccordionContent className="px-5 text-sm leading-6 text-muted-foreground">
                    {item.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>
      </main>

      <StoreFooter />
    </div>
  );
}
