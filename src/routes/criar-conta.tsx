import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, CheckCircle2, Copy, Gift, LoaderCircle } from "lucide-react";
import { toast } from "sonner";

import { CrispyLogo } from "@/components/crispy-logo";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDeviceFingerprint } from "@/lib/device-identity";
import { claimFreeLicenseKey } from "@/lib/free-keys.functions";
import { registerWithLicenseKey } from "@/lib/registration.functions";

export const Route = createFileRoute("/criar-conta")({
  head: () => ({
    meta: [
      { title: "Criar conta | Crispy" },
      {
        name: "description",
        content: "Ative sua key de licença e crie seu usuário e senha para acessar o Crispy.",
      },
      { property: "og:title", content: "Criar conta | Crispy" },
      {
        property: "og:description",
        content: "Ative sua key de licença e crie seu usuário e senha para acessar o Crispy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CreateAccountPage,
});

type CreatedAccount = { username: string; expiresAt: string };

function formatExpiration(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(new Date(value));
}

function CreateAccountPage() {
  const [freeEmail, setFreeEmail] = useState("");
  const [freeKey, setFreeKey] = useState("");
  const [freeKeyError, setFreeKeyError] = useState("");
  const [copiedFreeKey, setCopiedFreeKey] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [licenseKey, setLicenseKey] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const turnstileSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();
  const register = useServerFn(registerWithLicenseKey);
  const claimFreeKey = useServerFn(claimFreeLicenseKey);

  useEffect(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("key")?.trim();
      if (!fromUrl) return;
      const normalized = fromUrl.slice(0, 64).toUpperCase();
      setLicenseKey((current) => (current ? current : normalized));
    } catch {
      // Sem acesso à URL atual; o campo continua vazio para preenchimento manual.
    }
  }, []);

  const freeKeyClaim = useMutation({
    mutationFn: async () => {
      const email = freeEmail.trim();
      if (!email) throw new Error("Informe seu e-mail.");
      if (turnstileSiteKey && !turnstileToken) {
        throw new Error("Complete a verificação antiabuso antes de pegar a key.");
      }
      const result = await claimFreeKey({
        data: {
          email,
          deviceFingerprint: getDeviceFingerprint(),
          turnstileToken,
        },
      });
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    onSuccess: (result) => {
      setLicenseKey(result.key);
      setFreeKey(result.key);
      setFreeKeyError("");
      setError("");
      setCopiedFreeKey(false);
      toast.success("Key grátis de 1 dia liberada!");
    },
    onSettled: () => {
      setTurnstileToken("");
      setTurnstileReset((value) => value + 1);
    },
    onError: (cause) => {
      setFreeKey("");
      setFreeKeyError(
        cause instanceof Error ? cause.message : "Não foi possível liberar a key grátis.",
      );
    },
  });

  const createAccount = useMutation({
    mutationFn: async () => {
      const result = await register({
        data: { key: licenseKey.trim(), username: username.trim(), password },
      });
      if (!result.ok) throw new Error(result.message);
      return { username: result.username, expiresAt: result.expiresAt };
    },
    onSuccess: (result) => {
      setCreated(result);
      setPassword("");
      setConfirmPassword("");
    },
    onError: (cause) => setError(cause.message),
  });

  const claimFreeKeySubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFreeKeyError("");
    if (!freeEmail.trim()) return setFreeKeyError("Informe seu e-mail.");
    freeKeyClaim.mutate();
  };

  const copyFreeKey = async () => {
    if (!freeKey) return;
    try {
      await navigator.clipboard.writeText(freeKey);
      setCopiedFreeKey(true);
      toast.success("Key copiada.");
    } catch {
      toast.error("Não foi possível copiar a key.");
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!licenseKey.trim()) return setError("Informe a key de ativação.");
    if (!/^[A-Za-z0-9_.-]{2,32}$/.test(username.trim())) {
      return setError("Usuário inválido. Use letras, números, ponto, hífen ou sublinhado.");
    }
    if (password.length < 6) return setError("A senha deve ter pelo menos 6 caracteres.");
    if (password !== confirmPassword) return setError("As senhas não são iguais.");
    createAccount.mutate();
  };

  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-5 py-10">
      <div className="pointer-events-none absolute left-1/2 top-0 h-80 w-[40rem] -translate-x-1/2 rounded-full bg-primary/12 blur-3xl" />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <CrispyLogo />
        </div>

        <div className="rounded-2xl border bg-card p-6 shadow-2xl sm:p-8">
          {created ? (
            <div className="text-center">
              <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-success/15 text-success">
                <CheckCircle2 className="size-7" />
              </div>
              <h1 className="mt-5 text-2xl font-bold tracking-tight">Conta criada</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Entre no Crispy com o usuário{" "}
                <strong className="text-foreground">{created.username}</strong> e sua senha.
              </p>
              <div className="mt-5 rounded-xl border bg-muted/40 p-4 text-left">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                  Válida até
                </div>
                <div className="mt-1 text-sm font-bold">{formatExpiration(created.expiresAt)}</div>
              </div>
              <Button asChild className="mt-6 h-12 w-full font-bold">
                <Link to="/entrar">
                  Ir para o login <ArrowRight />
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold tracking-[-0.03em]">Criar conta</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Ative sua key para criar seu acesso.
              </p>

              <div className="mt-5 rounded-xl border border-primary/25 bg-primary/8 p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-primary">
                  <Gift className="size-4" />
                  Key grátis de 1 dia
                </div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Informe um e-mail que ainda não resgatou a key gratuita. Cada e-mail e cada PC
                  liberam uma única key de 1 dia; depois, só com key paga.
                </p>
                <form
                  onSubmit={claimFreeKeySubmit}
                  className="mt-3 flex flex-col gap-2 sm:flex-row"
                >
                  <Input
                    id="free-key-email"
                    type="email"
                    aria-label="E-mail para key grátis"
                    value={freeEmail}
                    onChange={(event) => setFreeEmail(event.target.value)}
                    placeholder="seu@email.com"
                    autoComplete="email"
                    maxLength={254}
                    disabled={freeKeyClaim.isPending}
                    className="h-11"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={freeKeyClaim.isPending}
                    className="h-11 shrink-0 font-bold"
                  >
                    {freeKeyClaim.isPending ? <LoaderCircle className="animate-spin" /> : <Gift />}
                    Pegar key
                  </Button>
                </form>
                {turnstileSiteKey ? (
                  <div className="mt-3">
                    <TurnstileWidget
                      siteKey={turnstileSiteKey}
                      resetKey={turnstileReset}
                      onToken={(token) => setTurnstileToken(token ?? "")}
                    />
                  </div>
                ) : null}
                {freeKeyError ? (
                  <p
                    role="alert"
                    className="mt-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  >
                    {freeKeyError}
                  </p>
                ) : null}
                {freeKey ? (
                  <div className="mt-3 rounded-lg border border-success/30 bg-success/10 p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-success">
                      Sua key gratuita de 1 dia
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <code className="min-w-0 flex-1 break-all font-mono text-sm font-bold text-foreground">
                        {freeKey}
                      </code>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void copyFreeKey()}
                        className="shrink-0"
                      >
                        {copiedFreeKey ? <CheckCircle2 /> : <Copy />}
                        {copiedFreeKey ? "Copiada" : "Copiar"}
                      </Button>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      A key já foi preenchida abaixo. Ela libera 1 dia de acesso depois de criar a
                      conta.
                    </p>
                  </div>
                ) : null}
              </div>

              <form onSubmit={submit} className="mt-6 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="activation-key">Key de ativação</Label>
                  <Input
                    id="activation-key"
                    value={licenseKey}
                    onChange={(event) => setLicenseKey(event.target.value)}
                    placeholder="CRISPY-XXXX-XXXX-XXXX"
                    autoComplete="off"
                    spellCheck={false}
                    required
                    className="h-12 font-mono uppercase"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="create-username">Usuário</Label>
                  <Input
                    id="create-username"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="Seu nome de usuário"
                    maxLength={32}
                    autoComplete="username"
                    required
                    className="h-12"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="create-password">Senha</Label>
                  <Input
                    id="create-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Mínimo de 6 caracteres"
                    maxLength={256}
                    autoComplete="new-password"
                    required
                    className="h-12"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="create-password-confirm">Confirmar senha</Label>
                  <Input
                    id="create-password-confirm"
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Digite a senha novamente"
                    maxLength={256}
                    autoComplete="new-password"
                    required
                    className="h-12"
                  />
                </div>
                {error ? (
                  <p
                    role="alert"
                    className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
                  >
                    {error}
                  </p>
                ) : null}
                <Button
                  type="submit"
                  disabled={createAccount.isPending}
                  className="h-12 w-full font-bold"
                >
                  {createAccount.isPending ? <LoaderCircle className="animate-spin" /> : null}
                  Criar conta {!createAccount.isPending ? <ArrowRight /> : null}
                </Button>
              </form>
            </>
          )}
        </div>

        {!created ? (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Já tem conta?{" "}
            <Link
              to="/entrar"
              className="font-semibold text-primary underline decoration-primary decoration-2 underline-offset-4"
            >
              Entrar
            </Link>
          </p>
        ) : null}
      </div>
    </main>
  );
}
