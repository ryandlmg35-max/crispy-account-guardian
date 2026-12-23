import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  KeyRound,
  LoaderCircle,
  Mail,
  QrCode,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clearClientToken, readClientToken } from "@/lib/client-storage";
import { gameById, type GameId } from "@/lib/games";
import { createPlanCheckout, getPlanCheckoutAvailability } from "@/lib/payments.functions";
import { writePendingPlan } from "@/lib/pending-plan";
import {
  findCrispyPlan,
  findPlanById,
  planPerDayLabel,
  planPriceLabel,
  planSavingsPercent,
  planSummary,
  plansForGame,
  type PlanId,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

type ClientPlansPanelProps = {
  canRedeem: boolean;
  onGoToRedeem: () => void;
  accountGameId?: GameId;
  initialGameId?: GameId | undefined;
  initialPlanId?: PlanId | undefined;
};

const GAME_ORDER: GameId[] = ["cs2", "r6", "bloodstrike", "valorant"];

const DEFAULT_PLAN_FOR_GAME: Record<GameId, PlanId> = {
  cs2: "weekly",
  r6: "r6-30d",
  bloodstrike: "bs-monthly",
  valorant: "val-monthly",
};

const PLAN_FAQ: Array<{ question: string; answer: string }> = [
  {
    question: "Posso assinar o plano de qualquer jogo na mesma conta?",
    answer:
      "Cada conta Crispy é vinculada a um jogo. Você pode comprar o plano de qualquer jogo por aqui; se o plano for de outro jogo, use a key para criar uma conta daquele jogo. A página do pedido mostra o botão certo depois do pagamento.",
  },
  {
    question: "O tempo do plano soma com a licença que eu já tenho?",
    answer:
      "Sim, quando o plano é do mesmo jogo da conta. A key resgatada soma a duração do plano à validade atual. Se a licença estiver expirada, a contagem começa no momento do resgate.",
  },
  {
    question: "Cada plano libera funções diferentes?",
    answer:
      "Não. Todos os planos de um mesmo jogo liberam o cheat completo; o que muda é a duração e o preço da key.",
  },
  {
    question: "Posso congelar a licença?",
    answer:
      "Sim. Qualquer licença com prazo pode ser congelada até 3 vezes; enquanto congelada o tempo não é descontado e o login no cheat fica bloqueado.",
  },
  {
    question: "O que é o plano Lifetime do BloodStrike e do Valorant?",
    answer:
      "É um pagamento único que deixa a licença do jogo sem data de expiração. Não precisa renovar e continua valendo em qualquer atualização do cheat.",
  },
  {
    question: "Como recebo minha key depois de comprar?",
    answer:
      "Ao comprar pelo Pix, a key é liberada automaticamente na página do pedido assim que o Mercado Pago confirmar o pagamento. Copie a key e resgate na aba Resgatar key da sua conta, ou use para criar sua conta.",
  },
];

export function ClientPlansPanel({
  canRedeem,
  onGoToRedeem,
  accountGameId,
  initialGameId,
  initialPlanId,
}: ClientPlansPanelProps) {
  const navigate = useNavigate();
  const [selectedGame, setSelectedGame] = useState<GameId>(initialGameId ?? accountGameId ?? "cs2");
  const [selectedIds, setSelectedIds] = useState<Record<GameId, PlanId>>(() => {
    const next: Record<GameId, PlanId> = { ...DEFAULT_PLAN_FOR_GAME };
    if (initialPlanId) {
      const pendingPlan = findPlanById(initialPlanId);
      if (pendingPlan) next[pendingPlan.game] = pendingPlan.id;
    }
    return next;
  });
  const [buyerEmail, setBuyerEmail] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [copied, setCopied] = useState(false);

  const plans = plansForGame(selectedGame);
  const game = gameById(selectedGame);
  const accountGame = accountGameId ? gameById(accountGameId) : null;
  const sameAccountGame = !accountGame || accountGame.id === selectedGame;
  const selected = findPlanById(selectedIds[selectedGame]) ?? plans[0] ?? findCrispyPlan("weekly");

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
      const token = readClientToken();
      if (!token) throw new Error("Entre na sua conta Crispy para comprar.");
      const result = await runCreateCheckout({ data: { planId: selected.id, email, token } });
      if (!result.ok && result.code === "auth_required") {
        clearClientToken();
        writePendingPlan({ id: selected.id, game: selected.game });
        void navigate({ to: "/entrar", replace: true });
      }
      return result;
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

  const selectPlan = (planId: PlanId) => {
    setSelectedIds((current) => ({ ...current, [selectedGame]: planId }));
    if (checkoutError) setCheckoutError("");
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

  const keyPrefix = game.keyPrefix;

  return (
    <div className="space-y-4">
      <section>
        <div className="flex items-center gap-2.5">
          <Crown className="size-5 text-primary" />
          <div>
            <h2 className="text-xl font-extrabold tracking-[-0.03em]">Planos por jogo</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Escolha o jogo, selecione o plano e pague via Pix. A key é liberada automaticamente.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-3" role="tablist" aria-label="Escolher jogo">
          {GAME_ORDER.map((gameId) => {
            const definition = gameById(gameId);
            const active = gameId === selectedGame;
            return (
              <button
                key={gameId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedGame(gameId);
                  if (checkoutError) setCheckoutError("");
                }}
                className={cn(
                  "cl-tile flex w-full cursor-pointer items-center gap-3 text-left transition-colors",
                  active ? "border-primary bg-primary/8" : "hover:border-white/20",
                )}
              >
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: definition.accent }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{definition.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {definition.shortName} · {definition.keyPrefix}
                  </span>
                </span>
                {active ? <Check className="size-4 shrink-0 text-primary" /> : null}
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex items-center gap-2.5">
          <span
            className="size-2.5 rounded-full"
            style={{ backgroundColor: game.accent }}
            aria-hidden="true"
          />
          <h3 className="text-lg font-extrabold tracking-[-0.02em]">
            {game.name}{" "}
            <span className="font-mono text-xs font-semibold text-muted-foreground">
              · {game.keyPrefix}-XXXX-XXXX-XXXX
            </span>
          </h3>
        </div>

        <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => {
            const active = plan.id === selected.id;
            const savings = planSavingsPercent(plan);
            return (
              <article
                key={plan.id}
                className={cn(
                  "cl-card relative flex flex-col p-5 transition-colors",
                  active ? "border-primary bg-primary/8" : "hover:border-white/20",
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
                <h4 className="mt-1 pr-24 text-xl font-extrabold tracking-[-0.03em]">
                  {plan.name}
                </h4>
                <div className="mt-4 flex items-end gap-1.5">
                  <span className="text-3xl font-extrabold tracking-[-0.04em]">
                    {planPriceLabel(plan)}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">
                    {plan.lifetime ? "Pagamento único · sem renovação" : planPerDayLabel(plan)}
                  </span>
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
                  variant={active ? "default" : "outline"}
                  onClick={() => selectPlan(plan.id)}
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

      <section className="cl-card p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
              <Sparkles className="size-3.5" /> Plano selecionado
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
              <h3 className="text-xl font-extrabold tracking-[-0.03em]">
                {game.shortName} — {selected.name}
              </h3>
              <span className="font-mono text-lg font-bold text-primary">
                {planPriceLabel(selected)}
              </span>
              <span className="text-sm text-muted-foreground">/ {selected.durationLabel}</span>
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {checkoutEnabled
                ? sameAccountGame
                  ? `Pague com Pix e receba automaticamente uma key ${keyPrefix} com ${selected.durationLabel} de duração. Ao resgatar, o tempo é somado à validade da sua licença atual.`
                  : `Pague com Pix e receba automaticamente uma key ${keyPrefix} de ${game.name} com ${selected.durationLabel} de duração. Sua conta atual é de ${accountGame.shortName}; use a key para criar uma conta ${game.shortName} e liberar o jogo.`
                : sameAccountGame
                  ? `Combine o pagamento com o suporte e receba uma key ${keyPrefix} com ${selected.durationLabel} de duração. Ao resgatar, o tempo é somado à validade da sua licença atual.`
                  : `Combine o pagamento com o suporte e receba uma key ${keyPrefix} de ${game.name} com ${selected.durationLabel} de duração. Sua conta atual é de ${accountGame.shortName}; a key serve para criar uma conta ${game.shortName}.`}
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
          <div className="cl-tile mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin text-primary" /> Verificando pagamento
            Pix...
          </div>
        ) : checkoutEnabled ? (
          <form onSubmit={submitCheckout} className="cl-tile mt-4 border-primary/25">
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
                className="mt-3 flex gap-2 rounded-xl border border-destructive/35 bg-destructive/12 px-3.5 py-2.5 text-sm text-destructive"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {checkoutError}
              </p>
            ) : null}
            <p className="mt-3 flex gap-2 text-xs leading-5 text-muted-foreground">
              <Mail className="mt-0.5 size-3.5 shrink-0 text-primary" />A cobrança Pix é gerada pelo
              Mercado Pago. Assim que o pagamento for confirmado, a key
              {` ${keyPrefix}`} aparece automaticamente na página do pedido — sem esperar
              atendimento.
            </p>
          </form>
        ) : (
          <div className="mt-4 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm leading-6 text-muted-foreground">
            O pagamento online ainda não está ativado neste ambiente. Fale com o suporte para
            combinar o pagamento do plano {game.shortName} {selected.name} (
            {planPriceLabel(selected)} / {selected.durationLabel}) e receba a key {keyPrefix} com a
            duração do plano.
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
              text: `Assim que o Mercado Pago confirmar o pagamento, a key ${keyPrefix}-XXXX-XXXX-XXXX aparece na página do pedido.`,
            },
            {
              step: "03",
              title: sameAccountGame ? "Ative na conta" : `Ative no ${game.shortName}`,
              text: sameAccountGame
                ? `Resgate na aba Resgatar key; o prazo entra somado à sua licença e libera o ${game.shortName} no launcher.`
                : `Use a key para criar sua conta ${game.shortName} na página do pedido; o acesso fica liberado no launcher.`,
            },
          ].map((item) => (
            <div key={item.step} className="cl-tile">
              <div className="font-mono text-[10px] font-bold text-primary">{item.step}</div>
              <div className="mt-1 text-sm font-bold">{item.title}</div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-bold">Perguntas sobre os planos</h2>
        <div className="mt-3 space-y-2">
          {PLAN_FAQ.map((entry) => (
            <details key={entry.question} className="cl-tile group">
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
