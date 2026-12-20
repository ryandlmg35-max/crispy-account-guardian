import { useState } from "react";
import { Check, Copy, KeyRound, LockKeyhole } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

export function IntegrationPanel() {
  const [copied, setCopied] = useState<"url" | "development" | "json" | null>(null);
  const projectId = import.meta.env["VITE_SUPABASE_PROJECT_ID"];
  const endpoint = `https://project--${projectId}.lovable.app/api/public/login`;
  const developmentEndpoint = `https://project--${projectId}-dev.lovable.app/api/public/login`;
  const publishableKey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  const requestExample = `POST ${endpoint}\nContent-Type: application/json\napikey: ${publishableKey}\nAuthorization: Bearer ${publishableKey}\n\n{\n  "username": "cliente001",\n  "password": "senha-do-cliente",\n  "hwid": "HWID-DO-COMPUTADOR",\n  "product": "crispy",\n  "version": "1.0"\n}`;

  const copy = async (kind: "url" | "development" | "json", value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(kind);
    toast.success(kind === "json" ? "Exemplo copiado." : "Endpoint copiado.");
    window.setTimeout(() => setCopied(null), 1800);
  };

  return (
    <section
      id="integracao"
      className="scroll-mt-8 overflow-hidden rounded-2xl border bg-sidebar text-sidebar-foreground shadow-sm"
    >
      <div className="grid gap-8 p-6 lg:grid-cols-[0.8fr_1.2fr] lg:p-8">
        <div>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sidebar-border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
            <LockKeyhole className="size-3" /> Conexão servidor a servidor
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Conecte o login.cpp</h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-sidebar-foreground/60">
            Use o mesmo JSON que o Crispy já envia. O endpoint valida senha, conta ativa, expiração
            e HWID antes de liberar o acesso.
          </p>
          <div className="mt-6 space-y-3 text-sm text-sidebar-foreground/75">
            <div className="flex gap-3">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" />O primeiro login válido
              vincula o HWID.
            </div>
            <div className="flex gap-3">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" />A chave privilegiada nunca
              entra no executável.
            </div>
            <div className="flex gap-3">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" />
              Sucesso: {'{"success":true,"message":"Login validado."}'}
            </div>
          </div>
          <div className="mt-7">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-sidebar-foreground/45">
              Endpoint estável de produção (após publicar)
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-sidebar-border bg-black/15 p-2 pl-3">
              <code className="min-w-0 flex-1 truncate text-xs text-sidebar-foreground/80">
                {endpoint}
              </code>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => copy("url", endpoint)}
                className="shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-primary"
                aria-label="Copiar endpoint"
              >
                {copied === "url" ? <Check className="text-primary" /> : <Copy />}
              </Button>
            </div>
            <div className="mb-2 mt-5 font-mono text-[10px] uppercase tracking-widest text-sidebar-foreground/45">
              Endpoint de teste
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-sidebar-border bg-black/15 p-2 pl-3">
              <code className="min-w-0 flex-1 truncate text-xs text-sidebar-foreground/80">
                {developmentEndpoint}
              </code>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => copy("development", developmentEndpoint)}
                className="shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-primary"
                aria-label="Copiar endpoint de teste"
              >
                {copied === "development" ? <Check className="text-primary" /> : <Copy />}
              </Button>
            </div>
          </div>
        </div>
        <div className="relative min-w-0 rounded-xl border border-sidebar-border bg-[oklch(0.14_0.025_165)]">
          <div className="flex items-center justify-between border-b border-sidebar-border px-4 py-3">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-sidebar-foreground/50">
              <KeyRound className="size-3.5" /> Requisição
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copy("json", requestExample)}
              className="text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-primary"
            >
              {copied === "json" ? <Check /> : <Copy />} Copiar
            </Button>
          </div>
          <pre className="overflow-x-auto p-5 font-mono text-[11px] leading-6 text-sidebar-foreground/75">
            <code>{requestExample}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
