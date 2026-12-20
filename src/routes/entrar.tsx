import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, LoaderCircle, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";

import { CrispyLogo } from "@/components/crispy-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { clientLogin } from "@/lib/account.functions";
import { writeClientToken } from "@/lib/client-storage";

export const Route = createFileRoute("/entrar")({
  head: () => ({
    meta: [
      { title: "Entrar | Crispy" },
      {
        name: "description",
        content:
          "Entre na sua área do cliente Crispy para baixar o cheat, renovar sua key e acompanhar as atualizações.",
      },
      { property: "og:title", content: "Entrar | Crispy" },
      {
        property: "og:description",
        content:
          "Entre na sua área do cliente Crispy para baixar o cheat, renovar sua key e acompanhar as atualizações.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClientLoginPage,
});

function ClientLoginPage() {
  const navigate = useNavigate();
  const runLogin = useServerFn(clientLogin);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const login = useMutation({
    mutationFn: () => runLogin({ data: { username: username.trim(), password } }),
    onSuccess: (result) => {
      if (!result.ok) {
        setError(result.message);
        return;
      }
      writeClientToken(result.token);
      toast.success(`Bem-vindo, ${result.username}!`);
      void navigate({ to: "/conta" });
    },
    onError: () => setError("Não foi possível entrar agora. Tente novamente."),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!username.trim() || !password) {
      setError("Informe seu usuário e sua senha.");
      return;
    }
    login.mutate();
  };

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <section className="crispy-grid relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-32 top-1/3 size-96 rounded-full border border-primary/15" />
        <div className="pointer-events-none absolute -right-16 top-[42%] size-64 rounded-full border border-primary/20" />
        <div className="pointer-events-none absolute -left-24 bottom-24 size-72 rounded-full bg-primary/10 blur-3xl" />
        <CrispyLogo inverse className="relative" />
        <div className="relative max-w-xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-sidebar-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
            <ShieldCheck className="size-3.5" /> Área do cliente
          </div>
          <h1 className="text-5xl font-extrabold leading-[1.05] tracking-[-0.045em]">
            Sua licença.
            <br />
            <span className="text-primary">Seu controle.</span>
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-sidebar-foreground/55">
            Acesse sua conta para baixar o Crispy.exe, acompanhar notícias e atualizações, resgatar
            keys de renovação e congelar sua licença quando precisar.
          </p>
          <div className="mt-8 grid max-w-md gap-3 text-sm text-sidebar-foreground/70">
            <div className="flex items-center gap-3 rounded-xl border border-sidebar-border bg-sidebar-accent/40 px-4 py-3">
              <UserRound className="size-4 shrink-0 text-primary" />
              Perfil com seus dados, validade e alteração de senha
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-sidebar-border bg-sidebar-accent/40 px-4 py-3">
              <LockKeyhole className="size-4 shrink-0 text-primary" />
              Download do executável principal com ícone do Crispy
            </div>
          </div>
        </div>
        <div className="relative font-mono text-[10px] uppercase tracking-[0.2em] text-sidebar-foreground/30">
          Crispy / Account Guardian / 1.0
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-[420px]">
          <CrispyLogo className="mb-12 lg:hidden" />
          <div className="mb-8">
            <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
              Login do cliente
            </p>
            <h2 className="text-3xl font-bold tracking-[-0.035em]">Entre na sua conta</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Use o usuário e a senha que você criou no Crispy.
            </p>
          </div>
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="client-username">Usuário</Label>
              <Input
                id="client-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Seu nome de usuário"
                autoComplete="username"
                maxLength={64}
                required
                className="h-12"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="client-password">Senha</Label>
              <Input
                id="client-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Sua senha"
                autoComplete="current-password"
                maxLength={256}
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
            <Button type="submit" disabled={login.isPending} className="h-12 w-full font-bold">
              {login.isPending ? <LoaderCircle className="animate-spin" /> : null}
              Entrar na minha conta {!login.isPending ? <ArrowRight /> : null}
            </Button>
          </form>
          <p className="mt-8 text-center text-sm text-muted-foreground">
            Ainda não tem conta?{" "}
            <Link
              to="/criar-conta"
              className="font-semibold text-primary underline decoration-primary decoration-2 underline-offset-4"
            >
              Criar conta com key
            </Link>
          </p>
          <p className="mt-3 text-center text-xs text-muted-foreground/80">
            Administrador?{" "}
            <Link
              to="/admin"
              className="font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-4"
            >
              Acessar painel administrativo
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
