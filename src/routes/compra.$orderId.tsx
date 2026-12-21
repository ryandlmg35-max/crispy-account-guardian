import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Crown,
  KeyRound,
  LoaderCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { CrispyLogo } from "@/components/crispy-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { redeemAccountKey } from "@/lib/account.functions";
import { readClientToken } from "@/lib/client-storage";
import { getPlanPurchaseStatus } from "@/lib/payments.functions";
import { isValidPurchaseOrderId, type PurchaseStatusResult } from "@/lib/payments-model";
import { findCrispyPlan, formatBRL, planPriceLabel } from "@/lib/plans";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/compra/$orderId")({
  head: () => ({
    meta: [
      { title: "Pedido Pix | Crispy" },
      {
        name: "description",
        content: "Pague com Pix e receba sua key Crispy automaticamente.",
      },
      { property: "og:title", content: "Pedido Pix | Crispy" },
      {
        property: "og:description",
        content: "Pague com Pix e receba sua key Crispy automaticamente.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PurchasePage,
});

function formatExpiry(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function PixQrImage({ base64 }: { base64: string }) {
  const source = base64.startsWith("data:") ? base64 : `data:image/png;base64,${base64}`;
  return (
    <img
      src={source}
      alt="QR Code Pix"
      className="mx-auto size-56 rounded-2xl border border-primary/25 bg-white p-2 shadow-[0_12px_40px_oklch(0.66_0.2_258_/_0.2)]"
    />
  );
}

function PurchasePage() {
  const { orderId } = Route.useParams();
  const queryClient = useQueryClient();
  const [token] = useState<string | null>(() => readClientToken());
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [redeemFeedback, setRedeemFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const runStatus = useServerFn(getPlanPurchaseStatus);
  const runRedeem = useServerFn(redeemAccountKey);
  const validOrder = useMemo(() => isValidPurchaseOrderId(orderId), [orderId]);

  const statusQuery = useQuery({
    queryKey: ["plan-purchase", orderId],
    queryFn: () => runStatus({ data: { orderId } }),
    enabled: validOrder,
    retry: false,
    refetchInterval: (query) => {
      const data = query.state.data as PurchaseStatusResult | undefined;
      if (!data) return 3000;
      if (!data.ok) return false;
      if (
        data.status === "approved" ||
        data.status === "rejected" ||
        data.status === "cancelled" ||
        data.status === "refunded"
      ) {
        return false;
      }
      return 3000;
    },
  });

  const redeemMutation = useMutation({
    mutationFn: async (key: string) => {
      if (!token) throw new Error("Entre na sua conta para resgatar esta key.");
      return runRedeem({ data: { token, key } });
    },
    onSuccess: (result) => {
      setRedeemFeedback({ ok: result.ok, message: result.message });
      if (result.ok) {
        toast.success(result.message);
        void queryClient.invalidateQueries({ queryKey: ["client-account"] });
      } else {
        toast.error(result.message);
      }
    },
    onError: (error) =>
      setRedeemFeedback({
        ok: false,
        message: error instanceof Error ? error.message : "Não foi possível resgatar a key.",
      }),
  });

  const copyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedKey(true);
      toast.success("Key copiada.");
      window.setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      toast.error("Não foi possível copiar a key.");
    }
  };

  const copyPix = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedPix(true);
      toast.success("Código Pix copiado.");
      window.setTimeout(() => setCopiedPix(false), 1800);
    } catch {
      toast.error("Não foi possível copiar o código Pix.");
    }
  };

  const data = statusQuery.data;
  const plan =
    data && data.ok && (data.status === "pending" || data.status === "approved")
      ? data.planId
        ? findCrispyPlan(data.planId)
        : null
      : null;

  return (
    <div className="relative min-h-screen overflow-hidden px-5 py-8 sm:px-8 sm:py-12">
      <div className="pointer-events-none absolute left-1/2 top-[-6rem] h-80 w-[42rem] -translate-x-1/2 rounded-full bg-primary/12 blur-3xl" />
      <div className="relative mx-auto max-w-3xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link to="/" aria-label="Início Crispy">
            <CrispyLogo />
          </Link>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="h-9 font-semibold">
              <Link to="/conta">
                <UserRound /> Minha conta
              </Link>
            </Button>
          </div>
        </div>

        {!validOrder ? (
          <section className="rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertTriangle className="size-7" />
            </div>
            <h1 className="mt-4 text-2xl font-extrabold tracking-[-0.03em]">Pedido inválido</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Esse link de compra não corresponde a um pedido Crispy válido. Volte aos planos e gere
              uma nova cobrança Pix.
            </p>
            <Button asChild className="mt-6 h-11 font-bold">
              <Link to="/conta">
                Voltar aos planos <ArrowRight />
              </Link>
            </Button>
          </section>
        ) : statusQuery.isPending ? (
          <section className="rounded-2xl border bg-card p-8 text-center shadow-sm">
            <LoaderCircle className="mx-auto size-8 animate-spin text-primary" />
            <h1 className="mt-4 text-xl font-bold">Consultando seu pedido...</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Estamos verificando o pagamento Pix com o Mercado Pago.
            </p>
          </section>
        ) : statusQuery.isError ? (
          <section className="rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertTriangle className="size-7" />
            </div>
            <h1 className="mt-4 text-2xl font-extrabold tracking-[-0.03em]">
              Não foi possível consultar o pedido
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Verifique sua conexão e tente novamente. Se o Pix já foi pago, sua key continua
              garantida assim que o pagamento for confirmado.
            </p>
            <Button className="mt-6 h-11 font-bold" onClick={() => void statusQuery.refetch()}>
              <RefreshCw /> Tentar novamente
            </Button>
          </section>
        ) : !data || !data.ok ? (
          <section className="rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertTriangle className="size-7" />
            </div>
            <h1 className="mt-4 text-2xl font-extrabold tracking-[-0.03em]">
              Pagamento indisponível
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {data && !data.ok
                ? data.message
                : "Não foi possível consultar esse pedido agora. Tente novamente em instantes."}
            </p>
            {data && !data.ok && data.code === "not_configured" ? (
              <p className="mt-2 text-xs text-muted-foreground">
                O pagamento online ainda não foi ativado neste ambiente. Fale com o suporte para
                finalizar sua compra.
              </p>
            ) : (
              <Button className="mt-6 h-11 font-bold" onClick={() => void statusQuery.refetch()}>
                <RefreshCw /> Tentar novamente
              </Button>
            )}
            <div className="mt-6">
              <Button asChild variant="outline" className="h-11 font-semibold">
                <Link to="/conta">Voltar aos planos</Link>
              </Button>
            </div>
          </section>
        ) : data.status === "approved" ? (
          <div className="space-y-6">
            <section className="overflow-hidden rounded-2xl border border-success/35 bg-card shadow-[0_16px_60px_oklch(0.66_0.2_258_/_0.16)]">
              <div className="crispy-grid relative border-b border-success/25 p-6 sm:p-8">
                <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-success/15 blur-3xl" />
                <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
                  <div className="grid size-14 place-items-center rounded-2xl bg-success/15 text-success">
                    <CheckCircle2 className="size-7" />
                  </div>
                  <div>
                    <Badge className="border border-success/30 bg-success/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-success">
                      Pagamento aprovado
                    </Badge>
                    <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                      Sua key já está liberada
                    </h1>
                    <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                      Plano {findCrispyPlan(data.planId).name} · {data.durationDays}{" "}
                      {data.durationDays === 1 ? "dia" : "dias"} · {formatBRL(data.amountCents)}{" "}
                      pago via Pix.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                <div className="rounded-2xl border border-primary/30 bg-primary/8 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                      <KeyRound className="size-3.5" /> Sua key Crispy
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8"
                      onClick={() => void copyKey(data.key)}
                    >
                      {copiedKey ? <Check className="text-primary" /> : <Copy />}
                      {copiedKey ? "Copiada" : "Copiar key"}
                    </Button>
                  </div>
                  <code className="mt-3 block break-all rounded-xl border bg-background/70 px-4 py-3 text-center font-mono text-lg font-bold tracking-[0.08em] text-foreground sm:text-xl">
                    {data.key}
                  </code>
                  <p className="mt-3 text-xs leading-5 text-muted-foreground">
                    Guarde esta key. Ela também pode ser resgatada depois na aba Resgatar key da sua
                    conta e soma {data.durationDays} {data.durationDays === 1 ? "dia" : "dias"} à
                    sua licença.
                  </p>
                </div>

                {redeemFeedback ? (
                  <div
                    role={redeemFeedback.ok ? "status" : "alert"}
                    className={cn(
                      "mt-4 flex gap-3 rounded-xl border p-4 text-sm",
                      redeemFeedback.ok
                        ? "border-success/30 bg-success/10 text-foreground"
                        : "border-destructive/30 bg-destructive/10 text-destructive",
                    )}
                  >
                    {redeemFeedback.ok ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                    ) : (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    )}
                    <span>{redeemFeedback.message}</span>
                  </div>
                ) : null}

                <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  {token ? (
                    <Button
                      type="button"
                      className="h-12 px-5 font-bold"
                      disabled={redeemMutation.isPending || redeemFeedback?.ok === true}
                      onClick={() => {
                        setRedeemFeedback(null);
                        redeemMutation.mutate(data.key);
                      }}
                    >
                      {redeemMutation.isPending ? (
                        <LoaderCircle className="animate-spin" />
                      ) : (
                        <KeyRound />
                      )}
                      {redeemFeedback?.ok ? "Key resgatada" : "Resgatar na minha conta"}
                    </Button>
                  ) : (
                    <Button asChild className="h-12 px-5 font-bold">
                      <a href={`/criar-conta?key=${encodeURIComponent(data.key)}`}>
                        <UserRound /> Criar conta com esta key <ArrowRight />
                      </a>
                    </Button>
                  )}
                  <Button asChild variant="secondary" className="h-12 px-5 font-bold">
                    <Link to={token ? "/conta" : "/entrar"}>
                      {token ? "Ir para minha conta" : "Já tenho conta"} <ArrowRight />
                    </Link>
                  </Button>
                </div>
              </div>
            </section>

            <section className="flex gap-3 rounded-2xl border bg-card p-5 text-xs leading-5 text-muted-foreground shadow-sm">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              <p>
                A key foi emitida automaticamente pelo servidor do Crispy depois da confirmação do
                pagamento no Mercado Pago. Se você resgatar na sua conta, o prazo é somado à
                validade atual; se a licença estiver expirada, a contagem começa no momento do
                resgate.
              </p>
            </section>
          </div>
        ) : data.status === "pending" ? (
          <div className="space-y-6">
            <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <div className="crispy-grid relative border-b p-6 sm:p-8">
                <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-primary/15 blur-3xl" />
                <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
                  <div className="grid size-14 place-items-center rounded-2xl bg-primary/12 text-primary">
                    <QrCode className="size-7" />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                      Pagamento Pix
                    </p>
                    <h1 className="mt-1 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                      Pague para liberar sua key
                    </h1>
                    {plan && data.status === "pending" ? (
                      <p className="mt-2 text-sm text-muted-foreground">
                        Plano {plan.name} · {plan.durationLabel} ·{" "}
                        <strong className="text-foreground">{planPriceLabel(plan)}</strong>
                      </p>
                    ) : (
                      <p className="mt-2 text-sm text-muted-foreground">
                        Estamos confirmando os dados do pedido com o Mercado Pago.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                {data.status === "pending" && data.qrCodeBase64 ? (
                  <PixQrImage base64={data.qrCodeBase64} />
                ) : null}

                {data.status === "pending" && data.qrCode ? (
                  <div className="mt-5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                        Pix copia e cola
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => void copyPix(data.qrCode ?? "")}
                      >
                        {copiedPix ? <Check className="text-primary" /> : <Copy />}
                        {copiedPix ? "Copiado" : "Copiar código"}
                      </Button>
                    </div>
                    <code className="mt-2 block max-h-32 overflow-y-auto break-all rounded-xl border bg-background/60 px-3 py-2.5 font-mono text-[11px] leading-5 text-muted-foreground">
                      {data.qrCode}
                    </code>
                  </div>
                ) : null}

                {data.status === "pending" && !data.qrCode && !data.qrCodeBase64 ? (
                  <p className="rounded-xl border bg-muted/25 p-4 text-sm leading-6 text-muted-foreground">
                    O Mercado Pago ainda está gerando a cobrança Pix. Esta página atualiza sozinha
                    em alguns segundos.
                  </p>
                ) : null}

                {data.status === "pending" ? (
                  <div className="mt-4 flex flex-wrap gap-3">
                    {data.ticketUrl ? (
                      <Button asChild variant="outline" className="h-11 font-semibold">
                        <a href={data.ticketUrl} target="_blank" rel="noopener noreferrer">
                          Abrir Pix no Mercado Pago <ArrowRight />
                        </a>
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant={data.qrCode || data.qrCodeBase64 ? "secondary" : "default"}
                      className="h-11 font-bold"
                      disabled={statusQuery.isFetching}
                      onClick={() => void statusQuery.refetch()}
                    >
                      {statusQuery.isFetching ? (
                        <LoaderCircle className="animate-spin" />
                      ) : (
                        <RefreshCw />
                      )}
                      Já paguei — verificar agora
                    </Button>
                  </div>
                ) : null}

                <div className="mt-5 flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/8 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex gap-3">
                    <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-primary" />
                    <p className="leading-6 text-muted-foreground">
                      A página confere o pagamento sozinha a cada poucos segundos. Assim que o Pix
                      cair, sua key aparece aqui.
                    </p>
                  </div>
                </div>

                {data.status === "pending" && formatExpiry(data.expiresAt) ? (
                  <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock3 className="size-3.5 text-primary" />
                    Pix válido até {formatExpiry(data.expiresAt)}. Depois disso, gere um novo Pix
                    nos planos.
                  </div>
                ) : null}

                {data.status === "pending" ? (
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <CalendarDays className="size-3.5 text-primary" />A key é liberada somente
                    depois da confirmação do pagamento pelo Mercado Pago.
                  </div>
                ) : null}
              </div>
            </section>

            <section className="flex gap-3 rounded-2xl border bg-card p-5 text-xs leading-5 text-muted-foreground shadow-sm">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              <p>
                O pagamento é processado pelo Mercado Pago. O Crispy não vê nem armazena dados
                bancários; a confirmação chega direto ao servidor do site.
              </p>
            </section>
          </div>
        ) : (
          <section className="rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
            <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertTriangle className="size-7" />
            </div>
            <h1 className="mt-4 text-2xl font-extrabold tracking-[-0.03em]">
              {data.status === "not_found"
                ? "Pedido não encontrado"
                : data.status === "cancelled"
                  ? "Pix expirado ou cancelado"
                  : data.status === "refunded"
                    ? "Pagamento estornado"
                    : "Pagamento não aprovado"}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {data.status === "not_found"
                ? "Ainda não encontramos esse pedido no Mercado Pago. Se você acabou de gerar o Pix, aguarde alguns instantes ou volte aos planos para criar uma nova cobrança."
                : data.message}
            </p>
            {data.status === "not_found" ? (
              <Button
                className="mt-6 h-11 font-bold"
                disabled={statusQuery.isFetching}
                onClick={() => void statusQuery.refetch()}
              >
                {statusQuery.isFetching ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
                Verificar novamente
              </Button>
            ) : (
              <Button asChild className="mt-6 h-11 font-bold">
                <Link to="/conta">
                  <Crown /> Voltar aos planos <ArrowRight />
                </Link>
              </Button>
            )}
            <div className="mt-4">
              <Button asChild variant="outline" className="h-10 font-semibold">
                <Link to="/conta">Ir para minha conta</Link>
              </Button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
