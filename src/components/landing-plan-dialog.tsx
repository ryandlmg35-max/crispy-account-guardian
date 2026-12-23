import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Check,
  LoaderCircle,
  Mail,
  QrCode,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clearClientToken, readClientToken } from "@/lib/client-storage";
import { gameById } from "@/lib/games";
import { createPlanCheckout, getPlanCheckoutAvailability } from "@/lib/payments.functions";
import { writePendingPlan } from "@/lib/pending-plan";
import { planPerDayLabel, planPriceLabel, type CrispyPlan } from "@/lib/plans";

const BUYER_EMAIL_KEY = "crispy_buyer_email";

export function LandingPlanDialog({
  plan,
  onClose,
}: {
  plan: CrispyPlan | null;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [hasAccount, setHasAccount] = useState(false);
  const open = plan !== null;
  const keyPrefix = plan ? gameById(plan.game).keyPrefix : "CRISPY";

  const runAvailability = useServerFn(getPlanCheckoutAvailability);
  const runCheckout = useServerFn(createPlanCheckout);

  const availability = useQuery({
    queryKey: ["landing-checkout-availability"],
    queryFn: () => runAvailability({ data: {} }),
    enabled: open,
    staleTime: 60_000,
    retry: false,
  });
  const checkoutEnabled = availability.data?.enabled === true;

  const checkout = useMutation({
    mutationFn: async (selected: CrispyPlan) => {
      const token = readClientToken();
      if (!token) throw new Error("Entre na sua conta Crispy para comprar.");
      const value = email.trim().toLowerCase();
      if (!value || !value.includes("@")) {
        throw new Error("Informe um e-mail válido para gerar o pagamento Pix.");
      }
      return runCheckout({ data: { planId: selected.id, email: value, token } });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        if (result.code === "auth_required") {
          clearClientToken();
          if (plan) writePendingPlan(plan);
          setHasAccount(false);
        }
        setError(result.message);
        return;
      }
      try {
        window.localStorage.setItem(BUYER_EMAIL_KEY, email.trim().toLowerCase());
      } catch {
        // Armazenamento indisponível: o e-mail continua valendo só para esta compra.
      }
      setError("");
      onClose();
      void navigate({ to: "/compra/$orderId", params: { orderId: result.orderId } });
    },
    onError: (cause) =>
      setError(cause instanceof Error ? cause.message : "Não foi possível gerar o Pix agora."),
  });

  useEffect(() => {
    if (!open) return;
    setError("");
    setHasAccount(Boolean(readClientToken()));
    try {
      const saved = window.localStorage.getItem(BUYER_EMAIL_KEY);
      if (saved) setEmail((current) => current || saved);
    } catch {
      // Ignora falha de armazenamento.
    }
  }, [open, plan?.id]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!plan || !checkoutEnabled || !hasAccount) return;
    setError("");
    checkout.mutate(plan);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      {plan ? (
        <DialogContent className="glass-panel max-w-md border-white/12 bg-[#081b36] p-6 text-foreground">
          <DialogHeader>
            <div className="mb-1 inline-flex w-fit items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
              <QrCode className="size-3.5" /> Checkout Pix
            </div>
            <DialogTitle className="text-2xl font-extrabold tracking-[-0.03em]">
              Plano {plan.name}
              {plan.game !== "cs2" ? ` · ${plan.game === "r6" ? "R6" : "BloodStrike"}` : ""}
            </DialogTitle>
            <DialogDescription className="text-sm leading-5 text-muted-foreground">
              {plan.tagline}
            </DialogDescription>
          </DialogHeader>

          <div className="glass-inset flex items-center justify-between gap-4 p-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                {plan.lifetime ? "Acesso vitalício" : `${plan.durationLabel} de acesso completo`}
              </div>
              <div className="mt-1 text-2xl font-extrabold tracking-[-0.04em] text-primary">
                {planPriceLabel(plan)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold text-foreground/85">
                {planPerDayLabel(plan)}
              </div>
              {plan.badge ? (
                <div className="mt-1 inline-flex rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                  {plan.badge}
                </div>
              ) : null}
            </div>
          </div>

          {availability.isPending ? (
            <div className="glass-inset flex items-center gap-2 p-4 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin text-primary" /> Verificando pagamento
              Pix...
            </div>
          ) : !checkoutEnabled ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm leading-6 text-muted-foreground">
                O pagamento Pix automático ainda não está ativado neste ambiente. Crie sua conta e
                fale com o suporte para combinar o pagamento do plano {plan.name} (
                {planPriceLabel(plan)} / {plan.durationLabel}).
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button asChild className="h-11 flex-1 font-bold">
                  <Link to="/criar-conta">
                    <ShieldCheck /> Criar conta
                  </Link>
                </Button>
                <Button type="button" variant="outline" className="h-11 flex-1" onClick={onClose}>
                  Fechar
                </Button>
              </div>
            </div>
          ) : !hasAccount ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-primary/25 bg-primary/8 p-4 text-sm leading-6 text-muted-foreground">
                <strong className="text-foreground">
                  Sua compra fica vinculada à sua conta Crispy.
                </strong>{" "}
                Crie sua conta (grátis) ou entre na sua conta para gerar o Pix do plano{" "}
                {plan.name} ({planPriceLabel(plan)}) e liberar o {gameById(plan.game).name} no
                launcher. Sem conta, a key não tem onde ser ativada.
              </div>

              {error ? (
                <p
                  role="alert"
                  className="flex gap-2 rounded-xl border border-destructive/35 bg-destructive/12 px-3.5 py-2.5 text-sm text-destructive"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
                </p>
              ) : null}

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button asChild className="h-11 flex-1 font-bold">
                  <Link to="/criar-conta" onClick={() => writePendingPlan(plan)}>
                    <ShieldCheck /> Criar conta e voltar
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-11 flex-1 font-semibold">
                  <Link to="/entrar" onClick={() => writePendingPlan(plan)}>
                    <UserRound /> Já tenho conta
                  </Link>
                </Button>
              </div>

              <ul className="space-y-1.5 text-xs leading-5 text-muted-foreground">
                <li className="flex gap-2">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  Criar a conta é grátis: pegue a key de teste pelo e-mail ou use uma key que já
                  tenha.
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  Ao entrar, o plano {plan.name} abre pronto na aba Planos para você pagar via Pix.
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  A key {keyPrefix} aparece na página do pedido assim que o pagamento for
                  confirmado.
                </li>
              </ul>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="landing-buyer-email">E-mail para o pagamento</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="landing-buyer-email"
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      if (error) setError("");
                    }}
                    placeholder="voce@email.com"
                    autoComplete="email"
                    inputMode="email"
                    maxLength={254}
                    required
                    className="h-12 pl-10"
                  />
                </div>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="flex gap-2 rounded-xl border border-destructive/35 bg-destructive/12 px-3.5 py-2.5 text-sm text-destructive"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {error}
                </p>
              ) : null}

              <Button
                type="submit"
                disabled={checkout.isPending}
                className="h-12 w-full font-bold"
              >
                {checkout.isPending ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <QrCode />
                )}
                Gerar Pix e comprar — {planPriceLabel(plan)}
              </Button>

              <ul className="space-y-1.5 text-xs leading-5 text-muted-foreground">
                <li className="flex gap-2">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  Cobrança gerada pelo Mercado Pago com QR Code e copia-e-cola, vinculada à sua
                  conta.
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  A key {keyPrefix} aparece na página do pedido assim que o Pix for confirmado.
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  Ao resgatar na conta do jogo certo, o tempo do plano soma com a validade atual da
                  sua licença.
                </li>
              </ul>
            </form>
          )}
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
