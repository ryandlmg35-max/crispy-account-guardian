import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle } from "lucide-react";
import { toast } from "sonner";

import { CrispyLogo } from "@/components/crispy-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSetupStatus, setupAdmin } from "@/lib/auth.functions";

const setupQuery = { queryKey: ["admin-setup"], queryFn: () => getSetupStatus() };

export const Route = createFileRoute("/configurar")({
  loader: ({ context }) => context.queryClient.ensureQueryData(setupQuery),
  head: () => ({
    meta: [
      { title: "Configurar administrador | Crispy" },
      {
        name: "description",
        content: "Configuração inicial protegida do administrador único do Crispy.",
      },
      { property: "og:title", content: "Configurar administrador | Crispy" },
      {
        property: "og:description",
        content: "Configuração inicial protegida do administrador único do Crispy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SetupPage,
});

function SetupPage() {
  const { data: setup } = useSuspenseQuery(setupQuery);
  const navigate = useNavigate();
  const runSetup = useServerFn(setupAdmin);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [setupKey, setSetupKey] = useState("");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      const result = await runSetup({ data: { email, password, setupKey } });
      if (!result.ok) throw new Error(result.message);
    },
    onSuccess: async () => {
      toast.success("Administrador configurado.", {
        description: "Entre com o e-mail e a senha que você acabou de criar.",
      });
      await navigate({ to: "/admin" });
    },
    onError: (cause) => setError(cause.message),
  });

  return (
    <main className="min-h-screen bg-sidebar px-6 py-8 text-sidebar-foreground sm:px-10">
      <div className="mx-auto max-w-6xl">
        <CrispyLogo inverse />
        <div className="mx-auto mt-16 max-w-lg pb-16">
          <Link
            to="/admin"
            className="mb-8 inline-flex items-center gap-2 text-sm text-sidebar-foreground/50 transition-colors hover:text-primary"
          >
            <ArrowLeft className="size-4" /> Voltar para o login do administrador
          </Link>
          {setup.hasAdmin ? (
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-8 text-center">
              <CheckCircle2 className="mx-auto size-10 text-primary" />
              <h1 className="mt-5 text-2xl font-bold">Configuração concluída</h1>
              <p className="mt-3 text-sm leading-6 text-sidebar-foreground/55">
                O administrador único já está configurado. Use o login para acessar o painel.
              </p>
              <Button asChild className="mt-6 font-bold">
                <Link to="/admin">
                  Ir para o login administrativo <ArrowRight />
                </Link>
              </Button>
            </div>
          ) : (
            <div className="rounded-2xl border border-sidebar-border bg-background p-6 text-foreground shadow-2xl sm:p-8">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                Configuração única
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight">Crie seu acesso</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Este será o único administrador do painel. A chave de configuração impede que outra
                pessoa conclua esta etapa.
              </p>
              {!setup.setupConfigured ? (
                <div
                  role="alert"
                  className="mt-6 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm leading-6 text-foreground"
                >
                  A chave de configuração ainda não foi definida no servidor. Adicione o segredo{" "}
                  <strong>CRISPY_SETUP_KEY</strong> para habilitar este formulário.
                </div>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    setError("");
                    save.mutate();
                  }}
                  className="mt-7 space-y-5"
                >
                  <div className="space-y-2">
                    <Label htmlFor="setup-email">Seu e-mail</Label>
                    <Input
                      id="setup-email"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      required
                      autoComplete="email"
                      className="h-11"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="setup-password">Sua senha</Label>
                    <Input
                      id="setup-password"
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      minLength={8}
                      maxLength={128}
                      required
                      autoComplete="new-password"
                      className="h-11"
                    />
                    <p className="text-xs text-muted-foreground">
                      Use pelo menos 8 caracteres. Prefira uma senha longa e exclusiva, sem
                      sequências ou senhas comuns.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="setup-key">Chave de configuração</Label>
                    <Input
                      id="setup-key"
                      type="password"
                      value={setupKey}
                      onChange={(event) => setSetupKey(event.target.value)}
                      required
                      autoComplete="off"
                      className="h-11"
                    />
                  </div>
                  {error ? (
                    <p
                      role="alert"
                      className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                    >
                      {error}
                    </p>
                  ) : null}
                  <Button type="submit" disabled={save.isPending} className="h-11 w-full font-bold">
                    {save.isPending ? <LoaderCircle className="animate-spin" /> : null} Criar
                    administrador <ArrowRight />
                  </Button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
