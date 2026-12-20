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
import { Switch } from "@/components/ui/switch";
import { createLicense, updateLicense } from "@/lib/licenses.functions";
import type { LicenseRecord } from "@/lib/license-model";

function toDateInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function toExpiration(value: string): string | null {
  return value ? new Date(`${value}T23:59:59.999`).toISOString() : null;
}

export function LicenseFormDialog({
  license,
  onClose,
  onSaved,
}: {
  license?: LicenseRecord;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [username, setUsername] = useState(license?.username ?? "");
  const [password, setPassword] = useState("");
  const [expiresOn, setExpiresOn] = useState(toDateInput(license?.expires_at ?? null));
  const [isActive, setIsActive] = useState(license?.is_active ?? true);
  const [error, setError] = useState("");
  const create = useServerFn(createLicense);
  const update = useServerFn(updateLicense);

  const save = useMutation({
    mutationFn: async () => {
      const values = {
        username: username.trim(),
        expiresAt: toExpiration(expiresOn),
        isActive,
      };
      const result = license
        ? await update({ data: { id: license.id, ...values, ...(password ? { password } : {}) } })
        : await create({ data: { ...values, password } });
      if (!result.ok) throw new Error(result.message);
    },
    onSuccess: () => {
      toast.success(license ? "Usuário atualizado." : "Usuário cadastrado.", {
        description: license
          ? "As regras de acesso já foram atualizadas."
          : "O primeiro login válido vinculará o HWID.",
      });
      onSaved();
      onClose();
    },
    onError: (cause) => setError(cause.message),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!username.trim()) return setError("Informe o nome de usuário.");
    if (!license && password.length < 6)
      return setError("A senha deve ter pelo menos 6 caracteres.");
    if (password && password.length < 6)
      return setError("A nova senha deve ter pelo menos 6 caracteres.");
    save.mutate();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl border-border/70 p-0 sm:max-w-[520px]">
        <form onSubmit={submit}>
          <DialogHeader className="border-b px-6 py-6 text-left">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
              Controle de acesso
            </div>
            <DialogTitle className="text-2xl tracking-tight">
              {license ? "Editar usuário" : "Novo usuário"}
            </DialogTitle>
            <DialogDescription>
              {license
                ? "Atualize as credenciais ou a validade da licença."
                : "Cadastre uma licença para liberar o acesso no Crispy."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 px-6 py-6">
            <div className="space-y-2">
              <Label htmlFor="license-username">Nome de usuário</Label>
              <Input
                id="license-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Ex.: cliente001"
                maxLength={64}
                autoComplete="off"
                className="h-11"
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="license-password">
                {license ? "Nova senha (opcional)" : "Senha"}
              </Label>
              <Input
                id="license-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={license ? "Deixe vazio para manter a atual" : "Mínimo de 6 caracteres"}
                maxLength={256}
                autoComplete="new-password"
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="license-expiration">Data de expiração</Label>
              <Input
                id="license-expiration"
                type="date"
                value={expiresOn}
                onChange={(event) => setExpiresOn(event.target.value)}
                className="h-11"
              />
              <p className="text-xs text-muted-foreground">
                Deixe em branco para uma licença sem validade. O acesso vale até o fim do dia
                escolhido.
              </p>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-xl border bg-muted/40 p-4">
              <div>
                <Label htmlFor="license-active" className="font-semibold">
                  Conta ativa
                </Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Contas desativadas não passam no login.
                </p>
              </div>
              <Switch id="license-active" checked={isActive} onCheckedChange={setIsActive} />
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

          <DialogFooter className="gap-2 border-t bg-muted/30 px-6 py-4">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending} className="min-w-32 font-bold">
              {save.isPending ? <LoaderCircle className="animate-spin" /> : null}
              {license ? "Salvar alterações" : "Cadastrar usuário"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
