import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, CloudUpload, LoaderCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CHEAT_RELEASE_FORMS,
  CHEAT_RELEASE_GAMES,
  type CheatReleaseGame,
} from "@/lib/cheat-releases-model";
import {
  getCheatReleaseStatus,
  prepareCheatReleaseUpload,
  publishCheatReleaseFromPanel,
  resetCheatReleaseFromPanel,
} from "@/lib/cheat-releases.functions";
import { supabase } from "@/integrations/supabase/client";

async function sha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function formatPublishedAt(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(parsed);
}

export function CheatReleasesPanel() {
  const [game, setGame] = useState<CheatReleaseGame>("cs2");
  const [version, setVersion] = useState("");
  const [files, setFiles] = useState<Partial<Record<string, File | null>>>({});
  const [formKey, setFormKey] = useState(0);
  const [progress, setProgress] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const runStatus = useServerFn(getCheatReleaseStatus);
  const runPrepare = useServerFn(prepareCheatReleaseUpload);
  const runPublish = useServerFn(publishCheatReleaseFromPanel);
  const runReset = useServerFn(resetCheatReleaseFromPanel);

  const statusQuery = useQuery({
    queryKey: ["cheat-releases"],
    queryFn: () => runStatus({ data: {} }),
    refetchInterval: 30_000,
  });

  const form = CHEAT_RELEASE_FORMS[game];
  const current = statusQuery.data?.games.find((item) => item.game === game) ?? null;

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["cheat-releases"] });

  const resetMutation = useMutation({
    mutationFn: async (target: CheatReleaseGame) => {
      const result = await runReset({ data: { game: target } });
      if (!result.ok) throw new Error(result.message ?? "Não foi possível restaurar.");
    },
    onSuccess: () => {
      toast.success("Build do painel removido; o jogo voltou ao padrão do site.");
      void refresh();
    },
    onError: (cause) => toast.error(cause.message),
  });

  const changeGame = (next: CheatReleaseGame) => {
    setGame(next);
    setFiles({});
    setFormKey((value) => value + 1);
  };

  const publish = async () => {
    const cleanVersion = version.trim();
    if (!cleanVersion) {
      toast.error("Informe a versão do build (ex.: 1.3).");
      return;
    }
    const selected = form.artifacts.filter((artifact) => files[artifact.id]);
    if (!selected.length) {
      toast.error("Escolha pelo menos um arquivo para enviar.");
      return;
    }
    for (const artifact of form.artifacts) {
      if (artifact.required && !files[artifact.id]) {
        toast.error(`Envie o arquivo principal: ${artifact.label}.`);
        return;
      }
    }
    setProgress("Calculando hashes dos arquivos...");
    try {
      const uploads: Array<{ artifact: string; path: string; sha256: string }> = [];
      for (const artifact of selected) {
        const file = files[artifact.id];
        if (!file) continue;
        setProgress(`Enviando ${artifact.label} (${(file.size / 1024 / 1024).toFixed(1)} MB)...`);
        const sha256 = await sha256Hex(file);
        const prepared = await runPrepare({
          data: { game, version: cleanVersion, fileName: file.name, sha256 },
        });
        if (!prepared.ok) throw new Error(prepared.message);
        const { error } = await supabase.storage
          .from(prepared.bucket)
          .uploadToSignedUrl(prepared.path, prepared.token, file, {
            contentType: "application/octet-stream",
          });
        if (error) throw new Error(`Falha ao enviar ${artifact.label}: ${error.message}`);
        uploads.push({ artifact: artifact.id, path: prepared.path, sha256 });
      }
      setProgress("Publicando novo manifesto...");
      const published = await runPublish({
        data: { game, version: cleanVersion, uploads },
      });
      if (!published.ok) throw new Error(published.message);
      toast.success(
        `Build ${cleanVersion} de ${form.label} publicado. O launcher baixa sozinho no próximo Injetar.`,
      );
      setVersion("");
      setFiles({});
      setFormKey((value) => value + 1);
      void refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Não foi possível publicar o build.");
    } finally {
      setProgress(null);
    }
  };

  const busy = progress !== null;
  const games = statusQuery.data?.games ?? [];

  return (
    <section id="cheat-releases" className="glass-panel scroll-mt-8 overflow-hidden">
      <div className="border-b border-white/10 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <CloudUpload className="size-5" /> Atualizações de cheats
        </h2>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-muted-foreground">
          Envie o build novo aqui (o arquivo vai direto para o bucket privado). O manifesto passa a
          servir a versão nova na hora: o CrispyLauncher baixa e valida o hash sozinho no próximo
          Injetar, sem republicar o site e sem o cliente precisar reinstalar o launcher. O bot do
          Discord também detecta a troca de versão/hash e anuncia no canal de updates.
        </p>
      </div>

      <div className="grid gap-3 border-b border-white/10 p-5 sm:grid-cols-2 xl:grid-cols-4">
        {games.length === 0
          ? CHEAT_RELEASE_GAMES.map((item) => (
              <div key={item} className="glass-tile p-4 text-xs text-muted-foreground">
                Carregando {CHEAT_RELEASE_FORMS[item].label}...
              </div>
            ))
          : games.map((item) => (
              <div key={item.game} className="glass-tile p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold">{item.label}</p>
                  <Badge
                    className={
                      item.source === "painel"
                        ? "border-primary/25 bg-primary/10 text-primary"
                        : "border-border bg-secondary text-muted-foreground"
                    }
                  >
                    {item.source === "painel" ? "Painel" : "Padrão"}
                  </Badge>
                </div>
                <p className="mt-2 font-mono text-xs text-foreground/80">v{item.version}</p>
                <div className="mt-2 space-y-1">
                  {item.artifacts.map((artifact) => (
                    <p key={artifact.id} className="truncate font-mono text-[10px] text-muted-foreground">
                      {artifact.label}: {artifact.sha256 ? `${artifact.sha256.slice(0, 16)}…` : "—"}
                    </p>
                  ))}
                </div>
                <p className="mt-2 text-[10px] text-muted-foreground">
                  {item.publishedAt
                    ? `Publicado no painel em ${formatPublishedAt(item.publishedAt)}`
                    : "Build padrão do site"}
                </p>
                {item.source === "painel" ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={resetMutation.isPending}
                    onClick={() => resetMutation.mutate(item.game)}
                    className="mt-2 h-8 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    <RotateCcw className="size-3" /> Restaurar padrão
                  </Button>
                ) : null}
              </div>
            ))}
      </div>

      <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <h3 className="text-sm font-bold">Publicar build novo</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">Jogo</label>
              <Select value={game} onValueChange={(value) => changeGame(value as CheatReleaseGame)}>
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHEAT_RELEASE_GAMES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {CHEAT_RELEASE_FORMS[item].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                Versão
              </label>
              <Input
                value={version}
                onChange={(event) => setVersion(event.target.value)}
                placeholder={current ? `Atual: ${current.version} — nova ex.: 1.3` : "Ex.: 1.3"}
                maxLength={24}
                className="h-10 font-mono"
              />
            </div>
          </div>

          <div key={formKey} className="mt-4 space-y-3">
            {form.artifacts.map((artifact) => {
              const currentArtifact = current?.artifacts.find((item) => item.id === artifact.id);
              return (
                <div key={artifact.id} className="glass-tile p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold">
                        {artifact.label}
                        {artifact.required ? (
                          <span className="text-destructive"> *</span>
                        ) : (
                          <span className="font-normal text-muted-foreground"> (opcional)</span>
                        )}
                      </p>
                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                        Atual: {currentArtifact?.sha256 ? currentArtifact.sha256.slice(0, 16) : "—"}
                      </p>
                    </div>
                    <input
                      type="file"
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null;
                        setFiles((previous) => ({ ...previous, [artifact.id]: file }));
                      }}
                      className="max-w-[55%] cursor-pointer text-xs file:mr-2 file:rounded-md file:border-0 file:bg-secondary file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-foreground"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-inset flex flex-col justify-between gap-4 p-4 sm:p-5">
          <div>
            <h3 className="text-sm font-bold">Como funciona o envio</h3>
            <ol className="mt-3 space-y-2.5 text-xs leading-5 text-muted-foreground">
              <li className="flex gap-2">
                <span className="font-mono text-primary">01</span> O navegador calcula o SHA-256 do
                arquivo e envia direto para o bucket privado via URL assinada.
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-primary">02</span> O painel grava o manifesto com
                versão, URL interna e hash; os arquivos ficam fora de rotas públicas.
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-primary">03</span> No próximo Injetar, o launcher
                consulta o manifesto, vê que o hash mudou e baixa o build novo automaticamente,
                conferindo o SHA-256.
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-primary">04</span> O bot do Discord faz polling em{" "}
                <code className="font-mono">/api/public/versions</code> e anuncia a nova build de
                cheat sozinho.
              </li>
            </ol>
          </div>
          <div className="space-y-2">
            <Button onClick={() => void publish()} disabled={busy} className="h-11 w-full font-bold">
              {busy ? (
                <>
                  <LoaderCircle className="animate-spin" /> {progress}
                </>
              ) : (
                <>
                  <CloudUpload /> Publicar build
                </>
              )}
            </Button>
            <p className="flex items-start gap-1.5 text-[11px] leading-4 text-muted-foreground">
              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
              Não altera o launcher instalado nem exige ação do cliente: a troca acontece no
              manifesto do servidor.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
