import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, LoaderCircle } from "lucide-react";

import { AuthShell } from "@/components/client-chrome";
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
    <AuthShell>
      <section className="cl-card p-6 sm:p-8">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
          Painel do administrador
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.03em]">Bem-vindo de volta</h1>
        <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
          Entre com seu e-mail e senha para continuar.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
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
        <p className="mt-5 text-center text-sm text-muted-foreground">
          É cliente?{" "}
          <Link
            to="/entrar"
            className="font-semibold text-primary underline decoration-primary/50 underline-offset-4"
          >
            Entrar na área do cliente
          </Link>
        </p>
        {!setup.hasAdmin ? (
          <p className="mt-2 text-center text-sm text-muted-foreground">
            Primeiro acesso?{" "}
            <Link
              to="/configurar"
              className="font-semibold text-foreground underline decoration-primary/70 underline-offset-4"
            >
              Configurar administrador
            </Link>
          </p>
        ) : null}
      </section>
    </AuthShell>
  );
}
