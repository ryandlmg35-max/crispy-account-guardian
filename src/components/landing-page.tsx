import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Gift, MessageCircle, ShieldCheck, Zap } from "lucide-react";

import { StoreFooter, StoreHeader } from "@/components/store-chrome";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { DISCORD_INVITE_URL, DISCORD_NAME } from "@/lib/community";
import { STORE_GAMES, type StoreGame } from "@/lib/store-games";

const HOME_FAQ = [
  {
    question: "O que é o Crispy?",
    answer:
      "É uma suíte de cheats para jogos competitivos no PC. No CS2 você escolhe entre o Crispy externo e somente leitura (padrão, sem injeção e sem driver) e o Deadstar, uma segunda opção com loader, injetor e DLL baixados pelo CrispyLauncher. Rainbow Six Siege é externo e somente leitura, sem injetar código e sem driver. O BloodStrike abre um assistente próprio como administrador e injeta quando o jogo abre. O Valorant é baixado e aberto como administrador já com a key da conta preenchida.",
  },
  {
    question: "Quais jogos têm cheat hoje?",
    answer:
      "Counter-Strike 2, Rainbow Six Siege, BloodStrike e Valorant já estão disponíveis. Fortnite, Rust, Apex, PUBG e Call of Duty aparecem como em breve.",
  },
  {
    question: "Como compro o cheat?",
    answer:
      "Abra um jogo disponível, escolha o plano e pague via Pix. A key aparece na página do pedido assim que o pagamento é confirmado.",
  },
  {
    question: "O cheat é indetectável?",
    answer:
      "Nenhum cheat é 100% indetectável. No CS2 o Crispy é externo e somente leitura — sem injeção, sem driver e sem escrever na memória do jogo — e o Deadstar (segunda opção) injeta a DLL no jogo; no R6 o cheat é externo e somente leitura, sem injeção e sem driver; BloodStrike e Valorant também são injetados. O uso é por sua conta e risco.",
  },
  {
    question: "Posso testar antes de comprar?",
    answer:
      "Sim. Crie sua conta e resgate uma key grátis por computador, sem cartão e sem assinatura: 1 dia no CS2 e 3 horas no Rainbow Six Siege, no BloodStrike e no Valorant.",
  },
  {
    question: "Como ativo a key?",
    answer:
      "Crie sua conta com a key ou resgate na área do cliente. O jogo correspondente fica liberado no launcher enquanto a licença estiver ativa.",
  },
  {
    question: "Onde tiro dúvidas ou acompanho novidades?",
    answer: `Entre no Discord da ${DISCORD_NAME}: lá saem os anúncios de atualização, avisos de manutenção e o suporte responde você diretamente.`,
  },
];

const HOME_STEPS = [
  {
    title: "Crie sua conta",
    text: "Cadastre-se com ou sem key em menos de um minuto. Escolha o jogo e resgate uma key grátis para testar: 1 dia no CS2 ou 3 horas no R6, no BloodStrike e no Valorant.",
  },
  {
    title: "Ative sua key",
    text: "Pagou via Pix? A key aparece na página do pedido na hora. Para renovar depois, resgate na área do cliente sem precisar criar outra conta.",
  },
  {
    title: "Baixe e jogue",
    text: "Com a key ativa, baixe o CrispyLauncher.exe na área do cliente, entre com sua conta, escolha o jogo liberado e clique em Injetar.",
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

function HeroHighlights() {
  const items = [
    { icon: Gift, label: "Key grátis", detail: "1 key por PC" },
    { icon: Zap, label: "Pix automático", detail: "Key na hora" },
    { icon: ShieldCheck, label: "Login protegido", detail: "Acesso por key" },
  ];

  return (
    <div className="st-hero-highlights">
      {items.map((item) => (
        <div key={item.label} className="st-hero-highlight">
          <item.icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="text-left">
            <p className="text-sm font-bold leading-tight">{item.label}</p>
            <p className="text-xs leading-tight text-muted-foreground">{item.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function LandingPage() {
  return (
    <div className="st-page">
      <StoreHeader />

      <main>
        <section className="st-hero">
          <div className="mx-auto max-w-3xl px-5 text-center sm:px-8">
            <p className="st-hero-kicker">
              <span className="st-hero-dot" aria-hidden="true" />
              Cheats para PC · CS2 · R6 · BloodStrike · Valorant
            </p>
            <h1 className="mt-4 text-balance text-4xl font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
              O cheat certo para <span className="text-shine">cada partida.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-muted-foreground">
              Aimbot, ESP e macros direto ao ponto, com entrega automática via Pix e suporte no
              Discord. Escolha o seu jogo para ver as funções e os planos.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild size="lg" className="h-12 px-7 font-bold">
                <a href="#jogos">
                  Escolher jogo <ArrowRight />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-7 font-semibold">
                <a href={DISCORD_INVITE_URL} target="_blank" rel="noreferrer">
                  <MessageCircle /> Entrar no Discord
                </a>
              </Button>
            </div>
            <HeroHighlights />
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

        <section id="como-funciona" className="scroll-mt-24 border-t border-white/8 py-16">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="st-eyebrow">Como funciona</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                  Do cadastro ao primeiro jogo
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                Três passos, sem instalação complicada e sem assinatura escondida.
              </p>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {HOME_STEPS.map((step, index) => (
                <article key={step.title} className="st-step">
                  <div className="st-step-num">{String(index + 1).padStart(2, "0")}</div>
                  <h3 className="mt-2 text-base font-extrabold tracking-[-0.02em]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.text}</p>
                </article>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild className="h-11 font-bold">
                <Link to="/criar-conta">
                  Criar conta grátis <ArrowRight />
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-11 font-semibold">
                <Link to="/entrar">Já tenho conta</Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="border-t border-white/8 py-16">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="st-community">
              <div className="max-w-xl">
                <p className="st-eyebrow">Comunidade</p>
                <h2 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                  Atualizações e suporte no Discord
                </h2>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">
                  Anúncios de cada nova build, avisos de manutenção, sorteios e atendimento direto
                  com a equipe no servidor da {DISCORD_NAME}.
                </p>
              </div>
              <Button asChild size="lg" className="h-12 shrink-0 px-7 font-bold">
                <a href={DISCORD_INVITE_URL} target="_blank" rel="noreferrer">
                  <MessageCircle /> Entrar no Discord
                </a>
              </Button>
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
              <p className="mt-3 max-w-xs text-sm leading-6 text-muted-foreground">
                Não achou o que procurava? Chama no Discord que a equipe responde.
              </p>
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
