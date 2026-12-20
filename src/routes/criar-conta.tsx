import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  LoaderCircle,
  ShieldCheck,
  UserPlus,
} from "lucide-react";

import { CrispyLogo } from "@/components/crispy-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerWithLicenseKey } from "@/lib/registration.functions";

export const Route = createFileRoute("/criar-conta")({
  head: () => ({
    meta: [
      { title: "Criar conta com key | Crispy" },
      {
        name: "description",
        content: "Ative sua key de licença e crie seu usuário e senha para acessar o Crispy.",
      },
      { property: "og:title", content: "Criar conta com key | Crispy" },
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
  const [licenseKey, setLicenseKey] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const register = useServerFn(registerWithLicenseKey);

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

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!licenseKey.trim()) return setError("Informe a key de ativação.");
    if (!/^[A-Za-z0-9_.-]{2,32}$/.test(username.trim())) {
      return setError(
        "O usuário deve ter de 2 a 32 caracteres, usando apenas letras, números, ponto, hífen ou sublinhado.",
      );
    }
    if (password.length < 6) return setError("A senha deve ter pelo menos 6 caracteres.");
    if (password !== confirmPassword) return setError("As senhas não são iguais.");
    createAccount.mutate();
  };

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-32 top-1/3 size-96 rounded-full border border-primary/10" />
        <div className="absolute -right-16 top-[42%] size-64 rounded-full border border-primary/15" />
        <CrispyLogo inverse />
        <div className="relative max-w-xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-sidebar-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
            <KeyRound className="size-3.5" /> Ativação de licença
          </div>
          <h1 className="text-5xl font-extrabold leading-[1.05] tracking-[-0.045em]">
            Sua key.
            <br />
            <span className="text-primary">Seu acesso.</span>
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-sidebar-foreground/55">
            Use a key que você recebeu para criar seu usuário e senha. O acesso começa na ativação e
            vai até a data de expiração mostrada na confirmação.
          </p>
          <div className="mt-8 space-y-3 text-sm text-sidebar-foreground/70">
            <div className="flex gap-3">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />A key só pode ser
              usada uma vez.
            </div>
            <div className="flex gap-3">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />O primeiro login no
              Crispy vincula o computador.
            </div>
            <div className="flex gap-3">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
              Você não precisa de acesso ao painel administrativo.
            </div>
          </div>
        </div>
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sidebar-foreground/30">
          Crispy / License Control / 1.0
        </div>
      </section>

      <section className="flex items-center justify-center bg-background px-6 py-12 sm:px-12">
        <div className="w-full max-w-[420px]">
          <CrispyLogo className="mb-12 lg:hidden" />
          {created ? (
            <div className="rounded-2xl border bg-card p-6 text-center shadow-sm sm:p-8">
              <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-success/15 text-success">
                <CheckCircle2 className="size-7" />
              </div>
              <h2 className="mt-5 text-2xl font-bold tracking-tight">Conta criada com sucesso</h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Abra o Crispy e faça login com o usuário <strong>{created.username}</strong> e a
                senha que você acabou de cadastrar.
              </p>
              <div className="mt-5 rounded-xl border bg-muted/40 p-4 text-left text-sm">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                  Acesso válido até
                </div>
                <div className="mt-1 font-bold text-foreground">
                  {formatExpiration(created.expiresAt)}
                </div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  O primeiro login válido no Crispy vincula esta conta ao computador usado.
                </p>
              </div>
              <Link
                to="/entrar"
                className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary underline decoration-primary decoration-2 underline-offset-4"
              >
                Voltar para a página inicial
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-8">
                <p className="mb-2 flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                  <UserPlus className="size-3.5" /> Criar conta
                </p>
                <h2 className="text-3xl font-bold tracking-[-0.035em]">Ative sua key de acesso</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Informe a key recebida e escolha o usuário e a senha que você usará no Crispy.
                </p>
              </div>
              <form onSubmit={submit} className="space-y-5">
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
                  <Label htmlFor="create-username">Nome de usuário</Label>
                  <Input
                    id="create-username"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="Ex.: cliente001"
                    maxLength={32}
                    autoComplete="username"
                    required
                    className="h-12"
                  />
                  <p className="text-xs text-muted-foreground">
                    De 2 a 32 caracteres: letras, números, ponto, hífen ou sublinhado.
                  </p>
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
                  Criar minha conta {!createAccount.isPending ? <ArrowRight /> : null}
                </Button>
              </form>
              <p className="mt-8 flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
                <ShieldCheck className="size-4" /> Já tem conta? Entre direto pelo Crispy.
              </p>
              <p className="mt-3 text-center text-xs text-muted-foreground/80">
                É administrador?{" "}
                <Link
                  to="/entrar"
                  className="font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-4"
                >
                  Acessar painel
                </Link>
              </p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
