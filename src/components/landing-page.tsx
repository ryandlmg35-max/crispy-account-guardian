import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  Download,
  Gift,
  KeyRound,
  LockKeyhole,
  Menu,
  Monitor,
  QrCode,
  ShieldCheck,
  Snowflake,
  Sparkles,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

import { CrispyLogo } from "@/components/crispy-logo";
import { LandingPlanDialog } from "@/components/landing-plan-dialog";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { readClientToken } from "@/lib/client-storage";
import { LAUNCHER_DOWNLOAD } from "@/lib/games";
import {
  CRISPY_PLANS,
  planPerDayLabel,
  planPriceLabel,
  planSavingsPercent,
  type CrispyPlan,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { label: "Jogos", href: "#jogos" },
  { label: "Cheats", href: "#cheats" },
  { label: "Planos", href: "#planos" },
  { label: "Como funciona", href: "#como-funciona" },
  { label: "FAQ", href: "#faq" },
];

type LandingGame = {
  id: string;
  name: string;
  short: string;
  status: "available" | "soon";
  tagline: string;
  accent: string;
  art?: string;
  artPosition?: string;
  character?: string;
  gradient?: string;
};

const LANDING_GAMES: LandingGame[] = [
  {
    id: "cs2",
    name: "Counter-Strike 2",
    short: "CS2",
    status: "available",
    tagline: "Aimbot · ESP · Lua API",
    accent: "#4da3ff",
    art: "/games/hero-cs2.jpg",
    artPosition: "78% 32%",
  },
  {
    id: "r6",
    name: "Rainbow Six Siege",
    short: "R6",
    status: "available",
    tagline: "Aimbot · Macro de recoil",
    accent: "#ff9f43",
    art: "/games/hero-r6.jpg",
    artPosition: "48% 26%",
  },
  {
    id: "valorant",
    name: "Valorant",
    short: "VAL",
    status: "soon",
    tagline: "Em breve no launcher",
    accent: "#ff4655",
    art: "/games/card-valorant-bg.png",
    character: "/games/card-valorant-jett.png",
  },
  {
    id: "fortnite",
    name: "Fortnite",
    short: "FN",
    status: "soon",
    tagline: "Em breve no launcher",
    accent: "#2f7df6",
    character: "/games/card-fortnite-char.png",
    gradient: "linear-gradient(135deg, #061a3d 0%, #0944a6 46%, #040c1a 100%)",
  },
  {
    id: "rust",
    name: "Rust",
    short: "RUST",
    status: "soon",
    tagline: "Em breve no launcher",
    accent: "#cd552f",
    art: "/games/hero-rust.jpg",
    artPosition: "58% 34%",
  },
  {
    id: "apex",
    name: "Apex Legends",
    short: "APEX",
    status: "soon",
    tagline: "Em breve no launcher",
    accent: "#e94f3c",
    art: "/games/hero-apex.jpg",
    artPosition: "78% 24%",
  },
  {
    id: "pubg",
    name: "PUBG",
    short: "PUBG",
    status: "soon",
    tagline: "Em breve no launcher",
    accent: "#f2a900",
    art: "/games/hero-pubg.jpg",
    artPosition: "56% 44%",
  },
  {
    id: "cod",
    name: "Call of Duty",
    short: "COD",
    status: "soon",
    tagline: "Em breve no launcher",
    accent: "#7dd3fc",
    art: "/games/hero-cod.jpg",
    artPosition: "68% 30%",
  },
];

type LandingProduct = {
  id: string;
  name: string;
  subtitle: string;
  art: string;
  artPosition: string;
  accent: string;
  tagline: string;
  features: string[];
  keyExample: string;
};

const LANDING_PRODUCTS: LandingProduct[] = [
  {
    id: "cs2",
    name: "Crispy CS2",
    subtitle: "Counter-Strike 2",
    art: "/games/hero-cs2.jpg",
    artPosition: "78% 32%",
    accent: "#4da3ff",
    tagline: "Aimbot com RCS, ESP completo e automação para dominar cada round.",
    features: [
      "Aimbot com RCS, smoothing, humanizer, multipoint e FOV por distância",
      "ESP e Chams com caixas, skeleton, vida, armas, flags e editor arrastável",
      "Radar completo, predição de granadas e Bomb Safe Zone",
      "Movimento e automação: Bunny Hop, Walk Bot e Auto Stop",
      "Lua API 5.4 com hot reload e perfis prontos (legit, semi rage)",
    ],
    keyExample: "CRISPY-XXXX-XXXX-XXXX",
  },
  {
    id: "r6",
    name: "Crispy R6",
    subtitle: "Rainbow Six Siege",
    art: "/games/hero-r6.jpg",
    artPosition: "48% 26%",
    accent: "#ff9f43",
    tagline: "Aimbot configurável e macro de recoil por operador, direto no menu.",
    features: [
      "Aimbot configurável com FOV, suavização e hotkeys",
      "Macro de recoil por operador no menu CRISPY MACRO",
      "HUD e teclas ajustáveis para cada arma",
      "Bypass silencioso abre o R6 direto no menu, sem tela de login",
      "Fecha automaticamente quando a licença expira",
    ],
    keyExample: "R6-XXXX-XXXX-XXXX",
  },
];

const TICKER_ITEMS = [
  "100% externo e somente leitura",
  "Sem injeção",
  "Sem driver",
  "Pix com entrega automática",
  "Sessão ECDSA P-256",
  "Vinculado ao HWID",
  "Launcher unificado",
  "CS2 + Rainbow Six",
  "Congelamento de licença",
  "1 dia grátis por PC",
];

const LANDING_STEPS = [
  {
    step: "01",
    title: "Escolha o plano",
    text: "Diário, semanal ou mensal: todos liberam o Crispy completo. Quanto maior o período, menor o custo por dia.",
  },
  {
    step: "02",
    title: "Pague com Pix",
    text: "A cobrança é gerada pelo Mercado Pago na hora. Pague pelo QR Code ou copia-e-cola do seu banco.",
  },
  {
    step: "03",
    title: "Receba a key na hora",
    text: "Assim que o pagamento é confirmado, a key CRISPY-XXXX aparece automaticamente na página do pedido.",
  },
  {
    step: "04",
    title: "Ative e chame no launcher",
    text: "Crie sua conta com a key ou resgate na área do cliente, baixe o CrispyLauncher.exe e clique em Injetar.",
  },
];

const LANDING_FEATURES: Array<{ icon: LucideIcon; title: string; text: string }> = [
  {
    icon: ShieldCheck,
    title: "100% externo e somente leitura",
    text: "Sem injeção, sem driver e sem escrever na memória do jogo. O Crispy lê o processo do jogo e desenha por cima.",
  },
  {
    icon: LockKeyhole,
    title: "Licença travada no seu PC",
    text: "Login assinado com ECDSA P-256 vinculado ao HWID, heartbeat a cada 60 segundos e selo de integridade no executável.",
  },
  {
    icon: Monitor,
    title: "Um launcher para tudo",
    text: "CS2 e R6 no mesmo app: login, grade de jogos, downloads validados por SHA-256 e tutorial de injeção por jogo.",
  },
  {
    icon: Zap,
    title: "Pix com entrega automática",
    text: "Pague com Pix e receba a key na página do pedido assim que o Mercado Pago confirmar. Sem esperar atendimento.",
  },
  {
    icon: Snowflake,
    title: "Congele quando precisar",
    text: "Vai ficar fora alguns dias? Pause o prazo da licença até 3 vezes e continue exatamente de onde parou.",
  },
  {
    icon: Gift,
    title: "1 dia grátis por PC",
    text: "Teste o Crispy completo por um dia sem cartão. Se gostar, escolha o plano diário, semanal ou mensal.",
  },
];

const LANDING_FAQ = [
  {
    question: "O que é o Crispy?",
    answer:
      "É um pacote de cheats externos e um launcher único para Counter-Strike 2 e Rainbow Six Siege. Você entra com a conta do site, valida a key e abre o jogo certo pelo botão Injetar — tudo em um só aplicativo.",
  },
  {
    question: "Quais jogos são suportados hoje?",
    answer:
      "Counter-Strike 2 e Rainbow Six Siege já têm cheat ativo no launcher. Valorant, Fortnite, Rust, Apex Legends, PUBG e Call of Duty aparecem na grade como em breve.",
  },
  {
    question: "O cheat é indetectável?",
    answer:
      "Nenhum cheat é 100% indetectável. O Crispy reduz a superfície de detecção sendo totalmente externo e somente leitura — sem injeção, sem driver e sem escrever na memória do jogo — mas o uso continua sendo por sua conta e risco.",
  },
  {
    question: "Como funciona a key?",
    answer:
      "Cada conta usa uma key do jogo: CRISPY-… para Counter-Strike 2 e R6-… para Rainbow Six Siege. Ao criar a conta com a key, o jogo correspondente fica liberado no launcher. Contas de acesso total liberam todos os jogos.",
  },
  {
    question: "Como recebo a key depois de comprar?",
    answer:
      "O pagamento é gerado pelo Mercado Pago via Pix. Assim que o pagamento é confirmado, a key aparece automaticamente na página do pedido. Copie a key e resgate na sua conta ou use para criar uma conta nova.",
  },
  {
    question: "Posso testar de graça?",
    answer:
      "Sim. A página de criação de conta libera 1 dia grátis por computador, sem cartão e sem assinatura, para você testar o Crispy completo antes de assinar.",
  },
  {
    question: "O tempo do plano soma com o que eu já tenho?",
    answer:
      "Sim. Ao resgatar uma key de renovação, a duração do plano é somada à validade atual da licença. Se a licença estiver expirada, a contagem começa no momento do resgate.",
  },
  {
    question: "Como funciona o launcher?",
    answer:
      "O CrispyLauncher.exe é o app desktop único: login, grade de 8 jogos, downloads validados por SHA-256 e tutorial de injeção para cada jogo. No CS2 ele conecta direto ao jogo com sessão assinada; no R6 baixa o bypass e abre o macro direto no menu.",
  },
  {
    question: "Posso pausar minha licença?",
    answer:
      "Sim. Qualquer licença com prazo pode ser congelada até 3 vezes na área do cliente. Enquanto estiver congelada, o tempo não passa e o login no cheat fica bloqueado.",
  },
];

function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "max-w-2xl",
        align === "center" && "mx-auto text-center",
        className,
      )}
    >
      <div
        className={cn(
          "inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-primary",
          align === "center" && "justify-center",
        )}
      >
        <span className="h-px w-6 bg-primary/60" />
        {eyebrow}
        {align === "center" ? <span className="h-px w-6 bg-primary/60" /> : null}
      </div>
      <h2 className="mt-3 text-3xl font-extrabold leading-[1.05] tracking-[-0.04em] sm:text-4xl lg:text-[2.75rem]">
        {title}
      </h2>
      {description ? (
        <p className="mt-4 text-sm leading-6 text-muted-foreground sm:text-base">{description}</p>
      ) : null}
    </div>
  );
}

function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    setHasSession(Boolean(readClientToken()));
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-[#050814]/78 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link to="/" aria-label="Crispy — página inicial" className="shrink-0">
          <CrispyLogo />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="lp-nav-link rounded-lg px-3.5 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 sm:flex">
          {hasSession ? (
            <Button asChild className="h-10 font-bold">
              <Link to="/conta">
                Minha conta <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="h-10 font-semibold">
                <Link to="/entrar">Entrar</Link>
              </Button>
              <Button asChild className="h-10 font-bold">
                <Link to="/criar-conta">
                  Criar conta <ArrowRight />
                </Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((value) => !value)}
          aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menuOpen}
          className="grid size-10 place-items-center rounded-xl border border-white/12 bg-white/[0.04] text-foreground sm:hidden"
        >
          {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {menuOpen ? (
        <div className="border-t border-white/8 bg-[#050814]/95 px-5 pb-5 pt-3 backdrop-blur-xl sm:hidden">
          <nav className="flex flex-col" aria-label="Navegação móvel">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-2 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button asChild variant="outline" className="h-11 font-semibold">
              <Link to="/entrar">Entrar</Link>
            </Button>
            <Button asChild className="h-11 font-bold">
              <Link to={hasSession ? "/conta" : "/criar-conta"}>
                {hasSession ? "Minha conta" : "Criar conta"}
              </Link>
            </Button>
          </div>
        </div>
      ) : null}
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden pb-10 pt-10 sm:pt-16 lg:pb-16 lg:pt-20">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="lp-hero-halo" />
        <div className="crispy-grid absolute inset-0 opacity-40 [mask-image:radial-gradient(80%_70%_at_50%_20%,black,transparent_80%)]" />
      </div>

      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8">
        <div className="lp-rise">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">
            <span className="lp-dot" />
            Crispy · Cheat externo para CS2 e R6
          </div>

          <h1 className="mt-5 text-4xl font-extrabold leading-[0.98] tracking-[-0.05em] sm:text-5xl lg:text-[4.1rem]">
            Seu jogo,
            <br />
            <span className="text-shine">no seu controle.</span>
          </h1>

          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
            Crispy é o cheat externo <strong className="font-semibold text-foreground">100%
            somente leitura</strong> para Counter-Strike 2 e Rainbow Six Siege. Um launcher único,
            licença protegida por HWID e entrega automática da key via Pix.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-13 px-7 text-[0.95rem] font-bold">
              <a href="#planos">
                Ver planos <ArrowRight />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-13 px-6 font-semibold">
              <Link to="/criar-conta">
                <Gift /> Criar conta grátis
              </Link>
            </Button>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
            {["Sem injeção ou driver", "Key na hora via Pix", "1 dia grátis por PC"].map(
              (item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <Check className="size-3.5 text-primary" /> {item}
                </span>
              ),
            )}
          </div>

          <div className="mt-8 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 backdrop-blur-md">
              <Download className="size-3.5 text-primary" />
              <a
                href={LAUNCHER_DOWNLOAD.href}
                download={LAUNCHER_DOWNLOAD.fileName}
                className="font-semibold text-foreground underline decoration-primary/60 decoration-2 underline-offset-4 transition-colors hover:text-primary"
              >
                Baixar {LAUNCHER_DOWNLOAD.fileName}
              </a>
              <span className="font-mono text-[10px] text-muted-foreground">
                v{LAUNCHER_DOWNLOAD.version} · {LAUNCHER_DOWNLOAD.sizeLabel}
              </span>
            </span>
          </div>
        </div>

        <div className="lp-rise lp-rise-2">
          <div className="relative mx-auto h-[400px] w-full max-w-[560px] sm:h-[470px] lg:h-[540px]">
            <div className="lp-hero-halo" />

            <article
              className="lp-stage-card lp-stage-main"
              style={{ "--lp-accent": "#4da3ff" } as CSSProperties}
            >
              <img
                src="/games/hero-cs2.jpg"
                alt="Arte do Counter-Strike 2"
                className="lp-stage-art"
                style={{ objectPosition: "78% 32%" }}
              />
              <div className="lp-stage-shade" />
              <div className="relative z-10 flex h-full flex-col justify-between p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="lp-tag lp-tag-live">
                    <span className="lp-dot" /> Disponível
                  </span>
                  <span className="lp-tag">CS2</span>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-white/60">
                    Cheat externo
                  </p>
                  <h3 className="mt-1 text-xl font-extrabold tracking-[-0.03em] text-white sm:text-3xl">
                    Counter-Strike 2
                  </h3>
                  <p className="mt-1 text-xs text-white/65">Aimbot · ESP · Lua API</p>
                </div>
              </div>
            </article>

            <article
              className="lp-stage-card lp-stage-sub"
              style={{ "--lp-accent": "#ff9f43" } as CSSProperties}
            >
              <img
                src="/games/hero-r6.jpg"
                alt="Arte do Rainbow Six Siege"
                className="lp-stage-art"
                style={{ objectPosition: "48% 26%" }}
              />
              <div className="lp-stage-shade" />
              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="lp-tag lp-tag-live">
                    <span className="lp-dot" /> Disponível
                  </span>
                  <span className="lp-tag">R6</span>
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-[-0.03em] text-white sm:text-xl">
                    Rainbow Six Siege
                  </h3>
                  <p className="mt-0.5 text-[11px] text-white/65">Aimbot · Macro de recoil</p>
                </div>
              </div>
            </article>

            <div className="lp-chip lp-chip-a lp-float">
              <ShieldCheck className="size-3.5" /> Sessão ECDSA P-256
            </div>
            <div className="lp-chip lp-chip-b lp-float" style={{ animationDelay: "-2.2s" }}>
              <Zap className="size-3.5" /> Pix → key na hora
            </div>
            <div className="lp-chip lp-chip-c lp-float" style={{ animationDelay: "-3.4s" }}>
              <Monitor className="size-3.5" /> Launcher v{LAUNCHER_DOWNLOAD.version} · CS2 + R6
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-12 max-w-7xl px-5 sm:px-8 lg:mt-16">
        <div className="glass-panel-soft grid grid-cols-2 gap-6 p-6 sm:p-7 lg:grid-cols-4">
          {[
            { value: "100%", label: "externo e somente leitura" },
            { value: "2", label: "jogos com cheat ativo" },
            { value: "3", label: "planos: diário, semanal e mensal" },
            { value: "1 dia", label: "grátis por PC para testar" },
          ].map((stat) => (
            <div key={stat.label} className="text-center lg:text-left">
              <div className="text-2xl font-extrabold tracking-[-0.04em] text-shine sm:text-3xl">
                {stat.value}
              </div>
              <div className="mt-1 text-xs leading-5 text-muted-foreground sm:text-sm">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function TrustTicker() {
  const groups = [0, 1];
  return (
    <div className="lp-ticker border-y border-white/8 bg-white/[0.02] py-3.5" aria-hidden="true">
      <div className="lp-ticker-track">
        {groups.map((group) => (
          <div key={group} className="lp-ticker-group">
            {TICKER_ITEMS.map((item) => (
              <span key={`${group}-${item}`} className="lp-ticker-item">
                <span className="lp-dot" />
                {item}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function GamesSection() {
  return (
    <section id="jogos" className="scroll-mt-24 py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            eyebrow="O que você joga?"
            title={
              <>
                Escolha seu <span className="text-shine">campo de batalha.</span>
              </>
            }
            description="Counter-Strike 2 e Rainbow Six Siege já rodam no launcher. Os próximos jogos entram na mesma conta e no mesmo aplicativo."
          />
          <Button asChild variant="outline" className="h-11 w-fit font-semibold">
            <a href="#cheats">
              Ver cheats em destaque <ArrowRight />
            </a>
          </Button>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {LANDING_GAMES.map((game) => {
            const available = game.status === "available";
            const content = (
              <>
                <div className="lp-tile-media" style={{ background: game.gradient }}>
                  {game.art ? (
                    <img
                      src={game.art}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      className="lp-tile-art"
                      style={{ objectPosition: game.artPosition ?? "center" }}
                    />
                  ) : null}
                  {game.character ? (
                    <img
                      src={game.character}
                      alt=""
                      aria-hidden="true"
                      loading="lazy"
                      className="lp-tile-char"
                    />
                  ) : null}
                </div>
                <div className="lp-tile-shade" />
                <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className={cn("lp-tag", available ? "lp-tag-live" : "lp-tag-soon")}>
                      {available ? (
                        <>
                          <span className="lp-dot" /> Disponível
                        </>
                      ) : (
                        "Em breve"
                      )}
                    </span>
                    <span className="lp-tile-code">
                      {game.short}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold leading-tight tracking-[-0.03em] text-white sm:text-xl">
                      {game.name}
                    </h3>
                    <p className="mt-1 text-[11px] text-white/60 sm:text-xs">{game.tagline}</p>
                    {available ? (
                      <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                        Ver cheat <ArrowRight className="size-3.5" />
                      </span>
                    ) : null}
                  </div>
                </div>
              </>
            );

            return available ? (
              <a
                key={game.id}
                href="#cheats"
                className="lp-tile"
                data-status="available"
                style={{ "--tile-accent": game.accent } as CSSProperties}
              >
                {content}
              </a>
            ) : (
              <article
                key={game.id}
                className="lp-tile"
                data-status="soon"
                style={{ "--tile-accent": game.accent } as CSSProperties}
              >
                {content}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function ProductsSection() {
  return (
    <section id="cheats" className="scroll-mt-24 py-6 sm:py-10">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="Cheats em destaque"
          title={
            <>
              Dois jogos, um launcher.{" "}
              <span className="text-shine">O mesmo Crispy completo.</span>
            </>
          }
          description="Todos os planos liberam todas as funções do jogo da sua key. O que muda entre diário, semanal e mensal é só quanto tempo você fica com o acesso."
        />

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {LANDING_PRODUCTS.map((product) => (
            <article
              key={product.id}
              className="lp-product"
              style={{ "--lp-accent": product.accent } as CSSProperties}
            >
              <div className="lp-product-art">
                <img
                  src={product.art}
                  alt={`Arte do ${product.subtitle}`}
                  loading="lazy"
                  style={{ objectPosition: product.artPosition }}
                />
                <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 p-4">
                  <span className="lp-tag lp-tag-live">
                    <span className="lp-dot" /> Disponível agora
                  </span>
                  <span className="lp-tag">{product.subtitle}</span>
                </div>
                <div className="absolute inset-x-0 bottom-0 z-10 p-5">
                  <h3 className="text-2xl font-extrabold tracking-[-0.03em] text-white sm:text-3xl">
                    {product.name}
                  </h3>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <p className="text-sm leading-6 text-muted-foreground">{product.tagline}</p>

                <ul className="mt-5 space-y-2.5">
                  {product.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex gap-2.5 text-sm leading-5 text-foreground/85"
                    >
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      {feature}
                    </li>
                  ))}
                </ul>

                <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-white/8 pt-5">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                      A partir de
                    </div>
                    <div className="mt-0.5 text-2xl font-extrabold tracking-[-0.04em]">
                      R$ 9,90
                      <span className="ml-1 text-xs font-semibold text-muted-foreground">/dia</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild className="h-11 font-bold">
                      <a href="#planos">
                        <Sparkles /> Assinar agora
                      </a>
                    </Button>
                    <Button asChild variant="outline" className="h-11 font-semibold">
                      <a href={LAUNCHER_DOWNLOAD.href} download={LAUNCHER_DOWNLOAD.fileName}>
                        <Download /> Baixar launcher
                      </a>
                    </Button>
                  </div>
                </div>

                <div className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground/70">
                  Key no formato {product.keyExample}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function StepsSection() {
  return (
    <section id="como-funciona" className="scroll-mt-24 py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          align="center"
          eyebrow="Como funciona"
          title={
            <>
              Da compra ao primeiro round em{" "}
              <span className="text-shine">poucos minutos.</span>
            </>
          }
          description="Sem burocracia: escolha o plano, pague pelo Pix e receba a key automaticamente na tela."
        />

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LANDING_STEPS.map((item) => (
            <article key={item.step} className="lp-step">
              <span className="lp-step-ghost" aria-hidden="true">
                {item.step}
              </span>
              <div className="lp-step-num">{item.step}</div>
              <h3 className="mt-3 text-lg font-extrabold tracking-[-0.03em]">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function PlansSection({
  onSelectPlan,
}: {
  onSelectPlan: (plan: CrispyPlan) => void;
}) {
  return (
    <section id="planos" className="scroll-mt-24 py-6 sm:py-10">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          align="center"
          eyebrow="Planos Crispy"
          title={
            <>
              Escolha quanto tempo quer <span className="text-shine">dominar.</span>
            </>
          }
          description="Pagamento via Pix com key liberada na hora. Todos os planos incluem o Crispy completo para o jogo da sua conta."
        />

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {CRISPY_PLANS.map((plan) => {
            const savings = planSavingsPercent(plan);
            return (
              <article
                key={plan.id}
                className="lp-plan"
                data-featured={plan.featured ? "true" : "false"}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                      {plan.durationLabel}
                    </div>
                    <h3 className="mt-1 text-2xl font-extrabold tracking-[-0.03em]">
                      {plan.name}
                    </h3>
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

                <div className="mt-5 flex items-end gap-2">
                  <span className="text-4xl font-extrabold tracking-[-0.05em]">
                    {planPriceLabel(plan)}
                  </span>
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

                <ul className="mt-5 space-y-2.5">
                  {plan.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex gap-2.5 text-sm leading-5 text-foreground/85"
                    >
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      {item}
                    </li>
                  ))}
                </ul>

                <div className="mt-auto pt-6">
                  <Button
                    type="button"
                    variant={plan.featured ? "default" : "outline"}
                    className="h-12 w-full font-bold"
                    onClick={() => onSelectPlan(plan)}
                  >
                    <QrCode /> Comprar com Pix
                  </Button>
                </div>
              </article>
            );
          })}
        </div>

        <div className="glass-panel-soft mt-6 flex flex-col items-center justify-between gap-4 p-5 text-center sm:flex-row sm:text-left">
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
              <Gift className="size-5" />
            </span>
            <div>
              <div className="text-sm font-bold">
                Ainda não quer comprar? Teste 1 dia grátis por PC.
              </div>
              <div className="mt-0.5 text-xs leading-5 text-muted-foreground">
                Sem cartão e sem assinatura — a key de teste é liberada na hora na página de
                criação de conta.
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap justify-center gap-2">
            <Button asChild variant="outline" className="h-10 font-semibold">
              <Link to="/criar-conta">
                <Gift /> Key grátis de 1 dia
              </Link>
            </Button>
            <Button asChild variant="ghost" className="h-10 font-semibold">
              <Link to="/entrar">
                Já tenho conta <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function FeaturesSection() {
  return (
    <section id="recursos" className="scroll-mt-24 py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          align="center"
          eyebrow="Por que o Crispy"
          title={
            <>
              Engenharia pensada para <span className="text-shine">durar.</span>
            </>
          }
          description="Menos superfície de detecção, licença protegida e um launcher que resolve tudo sem pedir login de novo no jogo."
        />

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LANDING_FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.title} className="lp-feature">
                <span className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-4 text-base font-extrabold tracking-[-0.02em]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.text}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function FaqSection() {
  return (
    <section id="faq" className="scroll-mt-24 py-6 sm:py-10 lg:pb-20">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <SectionHeading
            eyebrow="Perguntas frequentes"
            title={
              <>
                Tirando as <span className="text-shine">dúvidas.</span>
              </>
            }
            description="As respostas diretas para o que mais aparece antes da primeira compra."
          />
          <div className="glass-panel-soft mt-6 flex items-start gap-3 p-4">
            <KeyRound className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="text-xs leading-5 text-muted-foreground">
              Já é cliente? Acesse a{" "}
              <Link
                to="/entrar"
                className="font-semibold text-primary underline decoration-primary/60 underline-offset-4 hover:text-primary/80"
              >
                área do cliente
              </Link>{" "}
              para resgatar key, congelar licença e acompanhar seu plano.
            </div>
          </div>
        </div>

        <Accordion type="single" collapsible className="space-y-3">
          {LANDING_FAQ.map((item, index) => (
            <AccordionItem
              key={item.question}
              value={`faq-${index}`}
              className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] px-0 transition-colors data-[state=open]:border-primary/35 data-[state=open]:bg-primary/[0.06]"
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
  );
}

function FinalCta() {
  return (
    <section className="pb-16 pt-6 sm:pb-20">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="lp-cta px-6 py-12 text-center sm:px-10 sm:py-16">
          <div className="crispy-grid pointer-events-none absolute inset-0 opacity-35 [mask-image:radial-gradient(70%_70%_at_50%_40%,black,transparent_85%)]" />
          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/14 bg-white/[0.06] px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-primary backdrop-blur-md">
              <Sparkles className="size-3.5" /> Crispy · Account Guardian
            </div>
            <h2 className="mx-auto mt-5 max-w-3xl text-3xl font-extrabold leading-[1.02] tracking-[-0.04em] sm:text-4xl lg:text-5xl">
              Pronto para o <span className="text-shine">próximo round?</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
              Crie sua conta, resgate sua key e abra o Crispy no launcher em menos de dois minutos.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" className="h-13 px-7 font-bold">
                <Link to="/criar-conta">
                  Criar conta grátis <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-13 px-6 font-semibold">
                <a href="#planos">
                  <QrCode /> Ver planos
                </a>
              </Button>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-primary" /> 100% externo e somente leitura
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="size-3.5 text-primary" /> Entrega automática via Pix
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Monitor className="size-3.5 text-primary" /> Launcher para CS2 e R6
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-white/8 bg-[#04060f]/70">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Link to="/" aria-label="Crispy — página inicial" className="inline-block">
              <CrispyLogo />
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">
              Cheat externo e launcher unificado para Counter-Strike 2 e Rainbow Six Siege.
              Licença protegida por HWID, entrega automática via Pix e área do cliente completa.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["Sem injeção", "Sem driver", "ECDSA P-256"].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/70">
              Produto
            </h3>
            <ul className="mt-4 space-y-2.5">
              {[
                { label: "Jogos", href: "#jogos" },
                { label: "Cheats em destaque", href: "#cheats" },
                { label: "Planos", href: "#planos" },
                { label: "Como funciona", href: "#como-funciona" },
                { label: "FAQ", href: "#faq" },
              ].map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="lp-footer-link">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/70">
              Conta
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link to="/entrar" className="lp-footer-link">
                  Entrar
                </Link>
              </li>
              <li>
                <Link to="/criar-conta" className="lp-footer-link">
                  Criar conta
                </Link>
              </li>
              <li>
                <Link to="/conta" className="lp-footer-link">
                  Área do cliente
                </Link>
              </li>
              <li>
                <a
                  href={LAUNCHER_DOWNLOAD.href}
                  download={LAUNCHER_DOWNLOAD.fileName}
                  className="lp-footer-link"
                >
                  Baixar {LAUNCHER_DOWNLOAD.fileName}
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/70">
              Jogos
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <a href="#cheats" className="lp-footer-link">
                  Counter-Strike 2
                </a>
              </li>
              <li>
                <a href="#cheats" className="lp-footer-link">
                  Rainbow Six Siege
                </a>
              </li>
              <li className="text-sm leading-5 text-muted-foreground/70">
                Em breve: Valorant, Fortnite, Rust, Apex Legends, PUBG e Call of Duty.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-white/8 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Crispy. Todos os direitos reservados.</p>
          <p className="max-w-2xl sm:text-right">
            Nenhum cheat é 100% indetectável. O Crispy é externo e somente leitura, mas o uso é por
            sua conta e risco.
          </p>
        </div>
      </div>
    </footer>
  );
}

export function LandingPage() {
  const [selectedPlan, setSelectedPlan] = useState<CrispyPlan | null>(null);

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div className="lp-announce relative z-20 px-4 py-2 text-center font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground/80">
        Pix com entrega automática · 1 dia grátis por PC · Launcher unificado para CS2 e R6
      </div>

      <SiteHeader />

      <main>
        <Hero />
        <TrustTicker />
        <GamesSection />
        <ProductsSection />
        <StepsSection />
        <PlansSection onSelectPlan={setSelectedPlan} />
        <FeaturesSection />
        <FaqSection />
        <FinalCta />
      </main>

      <SiteFooter />

      <LandingPlanDialog plan={selectedPlan} onClose={() => setSelectedPlan(null)} />
    </div>
  );
}
