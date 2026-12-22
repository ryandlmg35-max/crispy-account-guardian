import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GAMES, type GameId } from "@/lib/games";
import { createLicenseKeys } from "@/lib/keys.functions";
import { cn } from "@/lib/utils";

export function LicenseKeyFormDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [game, setGame] = useState<GameId>("cs2");
  const [durationDays, setDurationDays] = useState("30");
  const [expiresOn, setExpiresOn] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState("");
  const createKeys = useServerFn(createLicenseKeys);

  const generate = useMutation({
    mutationFn: async () => {
      const days = Number(durationDays);
      const amount = Number(quantity);
      if (!Number.isInteger(days) || days < 1 || days > 3650) {
        throw new Error("Informe uma duração entre 1 e 3650 dias.");
      }
      if (!Number.isInteger(amount) || amount < 1 || amount > 50) {
        throw new Error("Informe uma quantidade entre 1 e 50 keys.");
      }
      let expiresAt: string | null = null;
      if (expiresOn) {
        const date = new Date(`${expiresOn}T23:59:59.999`);
        if (Number.isNaN(date.getTime())) throw new Error("Data de validade inválida.");
        if (date.getTime() <= Date.now()) {
          throw new Error("A validade da key precisa estar no futuro.");
        }
        expiresAt = date.toISOString();
      }
      const result = await createKeys({
        data: { game, durationDays: days, expiresAt, quantity: amount },
      });
      if (!result.ok) throw new Error(result.message);
      return { count: result.keys?.length ?? amount };
    },
    onSuccess: ({ count }) => {
      toast.success(count === 1 ? "Key gerada." : `${count} keys geradas.`, {
        description: "Copie e envie para o cliente usar na página de criação de conta.",
      });
      onCreated();
      onClose();
    },
    onError: (cause) => setError(cause.message),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    generate.mutate();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl border-border/70 p-0 sm:max-w-[520px]">
        <form onSubmit={submit}>
          <DialogHeader className="border-b px-6 py-6 text-left">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
              Ativação de licença
            </div>
            <DialogTitle className="text-2xl tracking-tight">Gerar key</DialogTitle>
            <DialogDescription>
              A pessoa usa a key na página pública para criar o próprio usuário e senha, sem acessar
              o painel administrativo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 px-6 py-6">
            <div className="space-y-2">
              <Label>Jogo liberado pela key</Label>
              <div className="grid grid-cols-2 gap-2">
                {GAMES.map((option) => {
                  const selected = game === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setGame(option.id)}
                      aria-pressed={selected}
                      className={cn(
                        "flex cursor-pointer flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all",
                        selected
                          ? "border-primary/60 bg-primary/12 shadow-[0_0_28px_-12px_var(--primary)]"
                          : "border-white/10 bg-white/[0.03] hover:border-white/25",
                      )}
                    >
                      <span className="text-sm font-bold">{option.shortName}</span>
                      <span className="text-[11px] leading-4 text-muted-foreground">
                        {option.name} · {option.keyPrefix}-XXXX-…
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                A conta criada com esta key só libera o jogo escolhido — CS2 e R6 nunca compartilham
                a mesma key.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="key-duration">Duração do acesso (dias)</Label>
              <Input
                id="key-duration"
                type="number"
                min={1}
                max={3650}
                step={1}
                value={durationDays}
                onChange={(event) => setDurationDays(event.target.value)}
                className="h-11"
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                Tempo de acesso liberado na conta depois que a key for ativada. Ex.: 30 dias.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="key-expiration">Validade da key para ativação (opcional)</Label>
              <Input
                id="key-expiration"
                type="date"
                value={expiresOn}
                onChange={(event) => setExpiresOn(event.target.value)}
                className="h-11"
              />
              <p className="text-xs text-muted-foreground">
                Até quando a key pode ser usada para criar a conta. Deixe em branco para não ter
                prazo. A expiração da conta é calculada a partir da ativação + duração acima.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="key-quantity">Quantidade de keys</Label>
              <Input
                id="key-quantity"
                type="number"
                min={1}
                max={50}
                step={1}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className="h-11"
              />
              <p className="text-xs text-muted-foreground">
                Cada key gerada só pode ser usada uma vez. Máximo de 50 por vez.
              </p>
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}
          </div>

          <DialogFooter className="gap-2 border-t bg-white/[0.03] px-6 py-4">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={generate.isPending} className="min-w-32 font-bold">
              {generate.isPending ? <LoaderCircle className="animate-spin" /> : null}
              Gerar key
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
