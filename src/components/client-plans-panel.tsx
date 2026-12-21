import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  Eye,
  KeyRound,
  LoaderCircle,
  Mail,
  Map,
  QrCode,
  ShieldCheck,
  Sparkles,
  Target,
  Terminal,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createPlanCheckout, getPlanCheckoutAvailability } from "@/lib/payments.functions";
import {
  CRISPY_PLANS,
  findCrispyPlan,
  planPerDayLabel,
  planPriceLabel,
  planSavingsPercent,
  planSummary,
  type PlanId,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

type ClientPlansPanelProps = {
  canRedeem: boolean;
  onGoToRedeem: () => void;
};

const INCLUDED_GROUPS: Array<{ icon: LucideIcon; title: string; items: string[] }> = [
  {
    icon: Target,
    title: "Combate completo",
    items: [
      "Aimbot com RCS, smoothing, humanizer, multipoint, predição e FOV por distância",
      "Triggerbot com seed, chance, delays e outliers",
      "Checagens de visibilidade, smoke, flash, air e alvo letal",
      "Auto Stop preditivo e perfis por grupo de arma",
    ],
  },
  {
    icon: Eye,
    title: "ESP e Chams",
    items: [
      "Caixas, skeleton, head marker, nome, vida, armadura, arma, munição, ping e flags",
      "Chams visível/oculto com visibilidade por pixel e editor de ESP arrastável",
      "Setas off-screen, sound ESP, hitboxes, bloom e efeitos de abate",
      "Sync de legit/spectator para controlar o que aparece na tela",
    ],
  },
  {
    icon: Map,
    title: "Mapa e granadas",
    items: [
      "Radar completo e radar web opcional via Lua",
      "Predição de granadas, trajetórias, quiques e raio de explosão",
      "Nade Helper com lineups, alinhamento e release automático",
      "Bomba marcada no mapa, timer, defuse e Bomb Safe Zone",
    ],
  },
  {
    icon: Zap,
    title: "Movimento e automação",
    items: [
      "Bunny Hop, Edge Jump e Auto Stop no mesmo controle de input",
      "Walk Bot com rotas, auto buy/reload, rejoin e disconnect",
      "Auto Accept de partidas e loadouts configuráveis",
      "Watermark, spectator list, keybind list e event log",
    ],
  },
  {
    icon: Terminal,
    title: "Lua API e personalização",
    items: [
      "Runtime Lua 5.4 em sandbox com hot reload e orçamento de recursos",
      "Storage, UI, desenho e snapshots imutáveis do jogo",
      "Perfis prontos (legit, full legit, semi rage) e configuração portátil",
      "DPI scaling, paleta customizada e layout arrastável",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Segurança e licenciamento",
    items: [
      "Cliente externo somente leitura: sem injeção, sem driver e sem escrita no CS2",
      "Login assinado ECDSA P-256 com vínculo por HWID",
      "Heartbeat a cada 60s, tolerância offline de 5 min e selo de integridade do executável",
      "Congelamento de licença até 3 vezes por licença",
    ],
  },
];

const PLAN_FAQ: Array<{ question: string; answer: string }> = [
  {
    question: "O tempo do plano soma com a licença que eu já tenho?",
    answer:
      "Sim. A key resgatada soma a duração do plano à validade atual. Se a licença estiver expirada, a contagem começa no momento do resgate.",
  },
  {
    question: "Cada plano libera funções diferentes?",
    answer:
      "Não. Diário, semanal e mensal liberam exatamente o mesmo Crispy completo; o que muda é a duração da key.",
  },
  {
    question: "Posso congelar a licença?",
    answer:
      "Sim. Qualquer licença com prazo pode ser congelada até 3 vezes; enquanto congelada o tempo não é descontado e o login no Crispy.exe fica bloqueado.",
  },
  {
    question: "O Crispy usa injeção ou driver?",
    answer:
      "Não. O cliente é externo e lê o processo do CS2 somente com permissão de leitura, sem escrever na memória do jogo, sem injeção e sem driver.",
  },
  {
    question: "O cheat é indetectável?",
    answer:
      "Nenhum cheat é indetectável. O Crispy reduz a superfície de detecção por ser externo e somente leitura, mas o uso continua sendo por sua conta e risco.",
  },
  {
    question: "Como recebo minha key depois de comprar?",
    answer:
      "Ao comprar pelo Pix, a key é liberada automaticamente na página do pedido assim que o Mercado Pago confirmar o pagamento. Copie a key e resgate na aba Resgatar key da sua conta, ou use para criar sua conta.",
  },
];

export function ClientPlansPanel({ canRedeem, onGoToRedeem }: ClientPlansPanelProps) {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<PlanId>("weekly");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [copied, setCopied] = useState(false);
  const selected = findCrispyPlan(selectedId);

  const runAvailability = useServerFn(getPlanCheckoutAvailability);
  const runCreateCheckout = useServerFn(createPlanCheckout);
  const availabilityQuery = useQuery({
    queryKey: ["plan-checkout-availability"],
    queryFn: () => runAvailability({ data: {} }),
    staleTime: 60_000,
    retry: false,
  });
  const checkoutEnabled = availabilityQuery.data?.enabled === true;

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      const email = buyerEmail.trim();
      if (!email) throw new Error("Informe um e-mail para gerar o pagamento Pix.");
      return runCreateCheckout({ data: { planId: selectedId, email } });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        setCheckoutError(result.message);
        return;
      }
      setCheckoutError("");
      void navigate({ to: "/compra/$orderId", params: { orderId: result.orderId } });
    },
    onError: (cause) =>
      setCheckoutError(
        cause instanceof Error ? cause.message : "Não foi possível iniciar o pagamento Pix.",
      ),
  });

  const submitCheckout = (event: React.FormEvent) => {
    event.preventDefault();
    setCheckoutError("");
    checkoutMutation.mutate();
  };

  const copySelectedPlan = async () => {
    try {
      await navigator.clipboard.writeText(planSummary(selected));
      setCopied(true);
      toast.success("Resumo do plano copiado.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Não foi possível copiar o resumo do plano.");
    }
  };

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="crispy-grid relative border-b p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-primary/15 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-xl bg-primary/12 text-primary">
              <Crown className="size-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Planos Crispy</h2>
              <p className="text-xs text-muted-foreground">
                Mesmo cheat completo em todos os planos. Pague via Pix e receba a key
                automaticamente.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 p-5 md:grid-cols-3 sm:p-6">
          {CRISPY_PLANS.map((plan) => {
            const active = plan.id === selectedId;
            const savings = planSavingsPercent(plan);
            return (
              <article
                key={plan.id}
                className={cn(
                  "relative flex flex-col rounded-2xl border p-5 transition-all",
                  active
                    ? "border-primary/60 bg-primary/8 shadow-[0_12px_40px_oklch(0.66_0.2_258_/_0.18)]"
                    : "border-border bg-muted/20 hover:border-primary/35",
                  plan.featured && !active && "border-primary/35",
                )}
              >
                {plan.badge ? (
                  <Badge
                    className={cn(
                      "absolute right-4 top-4 border px-2.5 py-0.5 text-[10px] font-bold",
                      plan.featured
                        ? "border-primary/40 bg-primary/15 text-primary"
                        : "border-success/30 bg-success/10 text-success",
                    )}
                  >
                    {plan.badge}
                  </Badge>
                ) : null}
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                  {plan.durationLabel}
                </div>
                <h3 className="mt-1 pr-24 text-xl font-extrabold tracking-[-0.03em]">
                  {plan.name}
                </h3>
                <div className="mt-4 flex items-end gap-1.5">
                  <span className="text-3xl font-extrabold tracking-[-0.04em]">
                    {planPriceLabel(plan)}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">{planPerDayLabel(plan)}</span>
                  {savings > 0 ? (
                    <Badge className="border-success/30 bg-success/10 px-2 py-0.5 text-[10px] font-bold text-success">
                      -{savings}% vs diário
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-3 min-h-10 text-sm leading-5 text-muted-foreground">
                  {plan.tagline}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {plan.highlights.map((item) => (
                    <li key={item} className="flex gap-2.5 text-sm leading-5 text-foreground/85">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
                <Button
                  type="button"
                  variant={active || plan.featured ? "default" : "outline"}
                  onClick={() => setSelectedId(plan.id)}
                  className="mt-5 h-11 w-full font-bold"
                >
                  {active ? (
                    <>
                      <Check /> Plano selecionado
                    </>
                  ) : (
                    <>Escolher {plan.name}</>
                  )}
                </Button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-primary/25 bg-primary/8 p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
              <Sparkles className="size-3.5" /> Plano selecionado
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
              <h3 className="text-xl font-extrabold tracking-[-0.03em]">{selected.name}</h3>
              <span className="font-mono text-lg font-bold text-primary">
                {planPriceLabel(selected)}
              </span>
              <span className="text-sm text-muted-foreground">/ {selected.durationLabel}</span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {checkoutEnabled
                ? `Pague com Pix e receba automaticamente uma key CRISPY com ${selected.durationLabel} de duração. Ao resgatar, o tempo é somado à validade da sua licença atual.`
                : `Combine o pagamento com o suporte e receba uma key CRISPY com ${selected.durationLabel} de duração. Ao resgatar, o tempo é somado à validade da sua licença atual.`}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10 font-semibold"
              onClick={() => void copySelectedPlan()}
            >
              {copied ? <Check className="text-primary" /> : <Copy />}
              {copied ? "Copiado" : "Copiar resumo"}
            </Button>
            {canRedeem ? (
              <Button
                type="button"
                variant="secondary"
                className="h-10 font-bold"
                onClick={onGoToRedeem}
              >
                <KeyRound /> Já tenho a key
              </Button>
            ) : null}
          </div>
        </div>

        {availabilityQuery.isPending ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border bg-background/40 p-4 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin text-primary" /> Verificando pagamento
            Pix...
          </div>
        ) : checkoutEnabled ? (
          <form
            onSubmit={submitCheckout}
            className="mt-4 rounded-xl border border-primary/30 bg-background/50 p-4"
          >
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
              <QrCode className="size-3.5" /> Pagamento automático via Pix
            </div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor="checkout-email">E-mail para o pagamento</Label>
                <Input
                  id="checkout-email"
                  type="email"
                  value={buyerEmail}
                  onChange={(event) => {
                    setBuyerEmail(event.target.value);
                    if (checkoutError) setCheckoutError("");
                  }}
                  placeholder="voce@email.com"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={254}
                  required
                  className="h-12"
                />
              </div>
              <Button
                type="submit"
                className="h-12 shrink-0 px-5 font-bold"
                disabled={checkoutMutation.isPending}
              >
                {checkoutMutation.isPending ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <QrCode />
                )}
                Comprar {selected.name} — {planPriceLabel(selected)}
              </Button>
            </div>
            {checkoutError ? (
              <p
                role="alert"
                className="mt-3 flex gap-2 rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {checkoutError}
              </p>
            ) : null}
            <p className="mt-3 flex gap-2 text-xs leading-5 text-muted-foreground">
              <Mail className="mt-0.5 size-3.5 shrink-0 text-primary" />A cobrança Pix é gerada pelo
              Mercado Pago. Assim que o pagamento for confirmado, a key aparece automaticamente na
              página do pedido — sem esperar atendimento.
            </p>
          </form>
        ) : (
          <div className="mt-4 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm leading-6 text-muted-foreground">
            O pagamento online ainda não está ativado neste ambiente. Fale com o suporte para
            combinar o pagamento do plano {selected.name} ({planPriceLabel(selected)} /{" "}
            {selected.durationLabel}) e receba a key CRISPY com a duração do plano.
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            {
              step: "01",
              title: "Escolha e pague",
              text: `Clique em Comprar com Pix para gerar a cobrança de ${planPriceLabel(selected)} e pague pelo app do banco em poucos segundos.`,
            },
            {
              step: "02",
              title: "Key liberada na hora",
              text: "Assim que o Mercado Pago confirmar o pagamento, a key CRISPY-XXXX-XXXX-XXXX aparece na página do pedido.",
            },
            {
              step: "03",
              title: "Ative na conta",
              text: "Resgate na aba Resgatar key; o prazo entra somado à sua licença e libera o Crispy.exe.",
            },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border bg-background/40 p-3.5">
              <div className="font-mono text-[10px] font-bold text-primary">{item.step}</div>
              <div className="mt-1 text-sm font-bold">{item.title}</div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary/12 text-primary">
            <Sparkles className="size-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">Tudo incluso em qualquer plano</h2>
            <p className="text-xs text-muted-foreground">
              Diário, semanal e mensal liberam o mesmo Crispy completo — muda só o tempo de licença.
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {INCLUDED_GROUPS.map((group) => {
            const Icon = group.icon;
            return (
              <article key={group.title} className="rounded-xl border bg-muted/20 p-4">
                <div className="flex items-center gap-2">
                  <Icon className="size-4 text-primary" />
                  <h3 className="text-sm font-bold">{group.title}</h3>
                </div>
                <ul className="mt-3 space-y-2">
                  {group.items.map((item) => (
                    <li key={item} className="flex gap-2 text-xs leading-5 text-muted-foreground">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold">Perguntas sobre os planos</h2>
        <div className="mt-4 space-y-3">
          {PLAN_FAQ.map((entry) => (
            <details
              key={entry.question}
              className="group rounded-xl border bg-muted/20 p-4 open:border-primary/30 open:bg-primary/5"
            >
              <summary className="cursor-pointer list-none text-sm font-semibold text-foreground">
                {entry.question}
              </summary>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{entry.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
