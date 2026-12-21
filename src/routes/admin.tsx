import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";

import { CrispyLogo } from "@/components/crispy-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { getSetupStatus } from "@/lib/auth.functions";

const setupQuery = { queryKey: ["admin-setup"], queryFn: () => getSetupStatus() };

export const Route = createFileRoute("/admin")({
  loader: ({ context }) => context.queryClient.ensureQueryData(setupQuery),
  head: () => ({
    meta: [
      { title: "Admin | Crispy Account Guardian" },
      {
        name: "description",
        content: "Acesso seguro ao painel administrativo de licenças do Crispy.",
      },
      { property: "og:title", content: "Admin | Crispy Account Guardian" },
      {
        property: "og:description",
        content: "Acesso seguro ao painel administrativo de licenças do Crispy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const { data: setup } = useSuspenseQuery(setupQuery);
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (signInError || !data.user) {
      setError("E-mail ou senha inválidos.");
      setLoading(false);
      return;
    }
    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: data.user.id,
      _role: "admin",
    });
    if (!isAdmin) {
      await supabase.auth.signOut();
      setError("Esta conta não tem permissão de administrador.");
      setLoading(false);
      return;
    }
    await navigate({ to: "/painel" });
  };

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <section className="crispy-grid relative hidden overflow-hidden border-r border-white/10 bg-[radial-gradient(120%_90%_at_0%_0%,oklch(0.45_0.18_255_/_0.32),transparent_58%),radial-gradient(100%_80%_at_100%_100%,oklch(0.4_0.18_285_/_0.24),transparent_60%)] p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-32 top-1/3 size-96 rounded-full border border-primary/15" />
        <div className="absolute -right-16 top-[42%] size-64 rounded-full border border-primary/20" />
        <div className="pointer-events-none absolute -left-24 bottom-24 size-72 rounded-full bg-primary/10 blur-3xl" />
        <CrispyLogo inverse className="relative" />
        <div className="relative max-w-xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-sidebar-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
            <ShieldCheck className="size-3.5" /> Acesso administrativo
          </div>
          <h1 className="text-5xl font-extrabold leading-[1.05] tracking-[-0.045em]">
            Suas licenças.
            <br />
            <span className="text-primary">Sob controle.</span>
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-sidebar-foreground/55">
            Gerencie usuários, dispositivos, keys e validade do Crispy em um único lugar seguro.
          </p>
        </div>
        <div className="relative font-mono text-[10px] uppercase tracking-[0.2em] text-sidebar-foreground/30">
          Crispy / Account Guardian / 1.0
        </div>
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="glass-panel w-full max-w-[440px] p-7 sm:p-9">
          <CrispyLogo className="mb-12 lg:hidden" />
          <div className="mb-8">
            <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
              Painel do administrador
            </p>
            <h2 className="text-shine text-3xl font-bold tracking-[-0.035em]">
              Bem-vindo de volta
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Entre com seu e-mail e senha para continuar.
            </p>
          </div>
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="admin-email">E-mail</Label>
              <Input
                id="admin-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="voce@exemplo.com"
                autoComplete="email"
                required
                className="h-12"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">Senha</Label>
              <Input
                id="admin-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Sua senha"
                autoComplete="current-password"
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
            <Button type="submit" disabled={loading} className="h-12 w-full font-bold">
              {loading ? <LoaderCircle className="animate-spin" /> : null}
              Entrar no painel {!loading ? <ArrowRight /> : null}
            </Button>
          </form>
          <p className="mt-8 text-center text-sm text-muted-foreground">
            É cliente?{" "}
            <Link
              to="/entrar"
              className="font-semibold text-primary underline decoration-primary decoration-2 underline-offset-4"
            >
              Entrar na área do cliente
            </Link>
          </p>
          {!setup.hasAdmin ? (
            <p className="mt-3 text-center text-sm text-muted-foreground">
              Primeiro acesso?{" "}
              <Link
                to="/configurar"
                className="font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-4"
              >
                Configurar administrador
              </Link>
            </p>
          ) : null}
        </div>
      </section>
    </main>
  );
}
