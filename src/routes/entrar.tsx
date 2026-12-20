import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, LoaderCircle } from "lucide-react";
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
    <main className="relative grid min-h-screen place-items-center overflow-hidden px-5 py-10">
      <div className="pointer-events-none absolute left-1/2 top-0 h-80 w-[40rem] -translate-x-1/2 rounded-full bg-primary/12 blur-3xl" />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <CrispyLogo />
        </div>

        <div className="rounded-2xl border bg-card p-6 shadow-2xl sm:p-8">
          <h1 className="text-2xl font-bold tracking-[-0.03em]">Entrar</h1>
          <form onSubmit={submit} className="mt-6 space-y-4">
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
                className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={login.isPending} className="h-12 w-full font-bold">
              {login.isPending ? <LoaderCircle className="animate-spin" /> : null}
              Entrar {!login.isPending ? <ArrowRight /> : null}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Não tem conta?{" "}
          <Link
            to="/criar-conta"
            className="font-semibold text-primary underline decoration-primary decoration-2 underline-offset-4"
          >
            Criar conta
          </Link>
        </p>
      </div>
    </main>
  );
}
