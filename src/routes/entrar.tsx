import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, CheckCircle2, KeyRound, LoaderCircle, ShieldCheck, Zap } from "lucide-react";
import { toast } from "sonner";

import { CrispyLogo } from "@/components/crispy-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { clientLogin } from "@/lib/account.functions";
import { clearClientToken, writeClientToken } from "@/lib/client-storage";

export const Route = createFileRoute("/entrar")({
  head: () => ({
    meta: [
      { title: "Entrar | Crispy" },
      {
        name: "description",
        content: "Entre na sua conta Crispy.",
      },
      { property: "og:title", content: "Entrar | Crispy" },
      {
        property: "og:description",
        content: "Entre na sua conta Crispy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClientLoginPage,
});

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: "100% externo e somente leitura",
    text: "Sem injeção, sem driver e sem escrever na memória do jogo.",
  },
  {
    icon: Zap,
    title: "Entrega automática via Pix",
    text: "Pague e receba sua key na hora, direto na página do pedido.",
  },
  {
    icon: KeyRound,
    title: "Sua key, sua conta",
    text: "Ative a licença e acompanhe validade e downloads em um só lugar.",
  },
];

function ClientLoginPage() {
  const navigate = useNavigate();
  const runLogin = useServerFn(clientLogin);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const login = useMutation({
    mutationFn: async () => {
      const value = identifier.trim();
      if (value.includes("@")) {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: value,
          password,
        });
        if (signInError || !data.user) throw new Error("E-mail ou senha inválidos.");
        const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", {
          _user_id: data.user.id,
          _role: "admin",
        });
        if (roleError || !isAdmin) {
          await supabase.auth.signOut();
          throw new Error("Esta conta não é administrador.");
        }
        return { kind: "admin" as const };
      }
      const result = await runLogin({ data: { username: value, password } });
      if (!result.ok) throw new Error(result.message);
      writeClientToken(result.token);
      return { kind: "client" as const, username: result.username };
    },
    onSuccess: (result) => {
      if (result.kind === "admin") {
        clearClientToken();
        toast.success("Bem-vindo, administrador!");
        void navigate({ to: "/conta" });
        return;
      }
      toast.success(`Bem-vindo, ${result.username}!`);
      void navigate({ to: "/conta" });
    },
    onError: (cause) =>
      setError(
        cause instanceof Error ? cause.message : "Não foi possível entrar agora. Tente novamente.",
      ),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!identifier.trim() || !password) {
      setError("Informe seu usuário e sua senha.");
      return;
    }
    login.mutate();
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-10 sm:py-14">
      <div className="pointer-events-none absolute left-1/2 top-[-8rem] h-96 w-[48rem] -translate-x-1/2 rounded-full bg-primary/14 blur-3xl" />

      <div className="relative w-full max-w-5xl">
        <div className="mb-6 flex justify-center lg:hidden">
          <Link to="/" aria-label="Voltar ao início">
            <CrispyLogo />
          </Link>
        </div>

        <div className="glass-panel overflow-hidden">
          <div className="grid lg:grid-cols-[1.08fr_1fr]">
            <section className="relative hidden overflow-hidden p-10 lg:flex lg:flex-col lg:justify-between">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_0%_0%,oklch(0.55_0.2_255_/_0.28),transparent_58%),radial-gradient(100%_80%_at_100%_100%,oklch(0.5_0.2_285_/_0.22),transparent_60%)]" />
              <div className="crispy-grid pointer-events-none absolute inset-0 opacity-50" />

              <div className="relative">
                <Link to="/" aria-label="Voltar ao início" className="inline-block">
                  <CrispyLogo />
                </Link>
              </div>

              <div className="relative py-10">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-primary backdrop-blur-md">
                  <span className="size-1.5 rounded-full bg-primary shadow-[0_0_10px_2px_oklch(0.67_0.2_255_/_0.8)]" />
                  Painel do cliente
                </div>
                <h2 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em]">
                  <span className="text-shine">Controle total</span>
                  <br />
                  da sua licença.
                </h2>
                <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">
                  Entre para ver o status da sua key, renovar o plano, baixar o cliente e resgatar
                  novas licenças.
                </p>

                <ul className="mt-8 space-y-4">
                  {HIGHLIGHTS.map((item) => (
                    <li key={item.title} className="flex gap-3.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                        <item.icon className="size-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-foreground">{item.title}</div>
                        <div className="mt-0.5 text-xs leading-5 text-muted-foreground">
                          {item.text}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative flex items-center gap-2 text-[11px] text-muted-foreground">
                <CheckCircle2 className="size-3.5 text-primary" />
                Acesso protegido e sessão criptografada
              </div>
            </section>

            <section className="relative flex flex-col justify-center p-6 sm:p-10">
              <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-px bg-gradient-to-b from-transparent via-white/12 to-transparent lg:block" />

              <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.24em] text-primary">
                Acessar conta
              </div>
              <h1 className="text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">
                <span className="text-shine">Entrar</span>
              </h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Use seu usuário e senha. Administradores entram com o e-mail cadastrado.
              </p>

              <form onSubmit={submit} className="mt-7 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="client-username">Usuário ou e-mail</Label>
                  <Input
                    id="client-username"
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    placeholder="Seu usuário ou e-mail do admin"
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
                    className="rounded-xl border border-destructive/35 bg-destructive/12 px-3.5 py-2.5 text-sm text-destructive"
                  >
                    {error}
                  </p>
                ) : null}
                <Button type="submit" disabled={login.isPending} className="h-12 w-full font-bold">
                  {login.isPending ? <LoaderCircle className="animate-spin" /> : null}
                  Entrar {!login.isPending ? <ArrowRight /> : null}
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-muted-foreground">
                Ainda não tem conta?{" "}
                <Link
                  to="/criar-conta"
                  className="font-semibold text-primary underline decoration-primary/70 decoration-2 underline-offset-4 transition-colors hover:text-primary/80"
                >
                  Criar conta
                </Link>
              </p>
            </section>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground/80">
          Crispy é 100% externo e somente leitura. Nenhum cheat é indetectável.
        </p>
      </div>
    </main>
  );
}
