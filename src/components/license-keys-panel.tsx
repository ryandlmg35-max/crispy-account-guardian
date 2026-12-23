import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { toast } from "sonner";

import { LicenseKeyFormDialog } from "@/components/license-key-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatDurationDays,
  licenseKeyStatus,
  type LicenseKeyRecord,
  type LicenseKeyStatusFilter,
} from "@/lib/license-key-model";
import { gameById, gameFromKeyCode } from "@/lib/games";
import { isThreeHourFreeKeyCode } from "@/lib/free-key-model";
import { getKeysDashboardData, revokeLicenseKey } from "@/lib/keys.functions";

function formatDate(value: string | null, includeTime = false): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    ...(includeTime ? { timeStyle: "short" } : {}),
  }).format(new Date(value));
}

function KeyStatus({ licenseKey }: { licenseKey: LicenseKeyRecord }) {
  const status = licenseKeyStatus(licenseKey);
  if (status === "used") {
    return <Badge className="border-primary/20 bg-primary/10 text-primary">Utilizada</Badge>;
  }
  if (status === "expired") {
    return (
      <Badge className="border-destructive/20 bg-destructive/10 text-destructive">Expirada</Badge>
    );
  }
  if (status === "revoked") {
    return <Badge className="border-border bg-secondary text-muted-foreground">Revogada</Badge>;
  }
  return <Badge className="border-success/20 bg-success/10 text-success">Disponível</Badge>;
}

export function LicenseKeysPanel() {
  const [searchDraft, setSearchDraft] = useState("");
  const [filters, setFilters] = useState<{
    query: string;
    status: LicenseKeyStatusFilter;
    page: number;
  }>({ query: "", status: "all", page: 1 });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const runKeys = useServerFn(getKeysDashboardData);
  const runRevoke = useServerFn(revokeLicenseKey);

  const keysQuery = useQuery({
    queryKey: ["license-keys", filters],
    queryFn: () => runKeys({ data: filters }),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["license-keys"] });

  const revoke = useMutation({
    mutationFn: async (id: string) => {
      const result = await runRevoke({ data: { id } });
      if (!result.ok) throw new Error(result.message);
    },
    onSuccess: () => {
      toast.success("Key revogada.");
      void refresh();
    },
    onError: (cause) => toast.error(cause.message),
  });

  const copyKey = async (licenseKey: LicenseKeyRecord) => {
    try {
      await navigator.clipboard.writeText(licenseKey.code);
      setCopiedId(licenseKey.id);
      toast.success("Key copiada.");
      window.setTimeout(
        () => setCopiedId((current) => (current === licenseKey.id ? null : current)),
        1800,
      );
    } catch {
      toast.error("Não foi possível copiar a key.");
    }
  };

  const data = keysQuery.data;
  const stats = data?.stats ?? { total: 0, available: 0, used: 0, expired: 0, revoked: 0 };
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 10)));

  const updateFilters = (changes: Partial<typeof filters>) => {
    setFilters((previous) => ({ ...previous, ...changes }));
  };

  const statCards = [
    {
      label: "Disponíveis",
      value: stats.available,
      className: "text-success",
    },
    { label: "Utilizadas", value: stats.used, className: "text-primary" },
    { label: "Expiradas", value: stats.expired, className: "text-destructive" },
    { label: "Revogadas", value: stats.revoked, className: "text-muted-foreground" },
  ];

  return (
    <section id="keys" className="glass-panel scroll-mt-8 overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-white/10 p-5 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <KeyRound className="size-5" /> Keys de ativação
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            O cliente cria a própria conta em <code className="font-mono">/criar-conta</code> usando
            uma key e gerencia a licença em <code className="font-mono">/conta</code>. O prefixo
            define o jogo: <code className="font-mono">CRISPY-</code> para CS2,{" "}
            <code className="font-mono">R6-</code> para Rainbow Six,{" "}
            <code className="font-mono">BS-</code> para BloodStrike e{" "}
            <code className="font-mono">VAL-</code> para Valorant.{" "}
            {data ? `${data.stats.total} keys no total.` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="h-10 font-semibold">
            <a href="/criar-conta" target="_blank" rel="noreferrer">
              Página pública <ExternalLink className="size-4" />
            </a>
          </Button>
          <Button onClick={() => setDialogOpen(true)} className="h-10 font-bold">
            <Plus /> Gerar key
          </Button>
        </div>
      </div>

      <div className="grid gap-3 border-b border-white/10 p-5 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => (
          <div key={stat.label} className="glass-tile p-4">
            <p className="text-xs font-semibold text-muted-foreground">{stat.label}</p>
            <div className={`mt-2 font-mono text-2xl font-bold ${stat.className}`}>
              {String(stat.value).padStart(2, "0")}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 border-b border-white/10 p-5 lg:flex-row lg:items-center lg:justify-between">
        <form
          className="relative"
          onSubmit={(event) => {
            event.preventDefault();
            updateFilters({ query: searchDraft.trim(), page: 1 });
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Buscar key (CRISPY, R6, BS ou VAL)"
            className="h-10 w-full pl-9 sm:w-72"
            aria-label="Buscar key"
          />
        </form>
        <div className="flex items-center gap-3">
          <Select
            value={filters.status}
            onValueChange={(status) =>
              updateFilters({ status: status as LicenseKeyStatusFilter, page: 1 })
            }
          >
            <SelectTrigger className="h-10 w-full sm:w-48" aria-label="Filtrar keys por status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              <SelectItem value="available">Disponíveis</SelectItem>
              <SelectItem value="used">Utilizadas</SelectItem>
              <SelectItem value="expired">Expiradas</SelectItem>
              <SelectItem value="revoked">Revogadas</SelectItem>
            </SelectContent>
          </Select>
          {keysQuery.isFetching ? (
            <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
          ) : null}
        </div>
      </div>

      {keysQuery.isError ? (
        <div className="grid place-items-center px-6 py-14 text-center">
          <div className="grid size-12 place-items-center rounded-2xl bg-destructive/10">
            <RefreshCw className="size-5 text-destructive" />
          </div>
          <h3 className="mt-4 font-bold">Não foi possível carregar as keys</h3>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            Verifique sua conexão ou tente novamente em instantes.
          </p>
          <Button variant="outline" className="mt-5" onClick={() => void keysQuery.refetch()}>
            <RefreshCw /> Tentar novamente
          </Button>
        </div>
      ) : keysQuery.isPending ? (
        <div className="grid place-items-center px-6 py-16 text-center">
          <LoaderCircle className="size-5 animate-spin text-primary" />
          <p className="mt-3 text-sm text-muted-foreground">Carregando keys...</p>
        </div>
      ) : data && data.keys.length > 0 ? (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-white/[0.04] hover:bg-white/[0.04]">
                  <TableHead className="px-5 py-4 text-[10px] uppercase tracking-wider">
                    Key
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider">Status</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider">Duração</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider">Expira em</TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider">
                    Utilizada por
                  </TableHead>
                  <TableHead className="text-[10px] uppercase tracking-wider">Criada em</TableHead>
                  <TableHead className="w-14 px-4">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.keys.map((licenseKey) => {
                  const status = licenseKeyStatus(licenseKey);
                  const canRevoke = !licenseKey.used_at && !licenseKey.revoked_at;
                  const keyGame = gameById(gameFromKeyCode(licenseKey.code));
                  return (
                    <TableRow key={licenseKey.id}>
                      <TableCell className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide"
                            style={{
                              borderColor: `${keyGame.accent}55`,
                              backgroundColor: keyGame.accentSoft,
                              color: keyGame.accent,
                            }}
                            title={keyGame.name}
                          >
                            {keyGame.shortName}
                          </span>
                          <code className="whitespace-nowrap rounded bg-secondary px-2 py-1 font-mono text-xs font-semibold tracking-wide">
                            {licenseKey.code}
                          </code>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => void copyKey(licenseKey)}
                            aria-label={`Copiar key ${licenseKey.code}`}
                          >
                            {copiedId === licenseKey.id ? (
                              <Check className="text-primary" />
                            ) : (
                              <Copy />
                            )}
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell>
                        <KeyStatus licenseKey={licenseKey} />
                      </TableCell>
                      <TableCell className="text-xs">
                        {isThreeHourFreeKeyCode(licenseKey.code)
                          ? "3 horas"
                          : formatDurationDays(licenseKey.duration_days)}
                      </TableCell>
                      <TableCell className="text-xs">
                        {licenseKey.expires_at ? formatDate(licenseKey.expires_at) : "Sem prazo"}
                      </TableCell>
                      <TableCell>
                        {licenseKey.used_by_username ? (
                          <div>
                            <div className="text-xs font-semibold">
                              {licenseKey.used_by_username}
                            </div>
                            <div className="mt-1 text-[11px] text-muted-foreground">
                              {formatDate(licenseKey.used_at, true)}
                            </div>
                          </div>
                        ) : licenseKey.used_by ? (
                          <span className="text-xs text-muted-foreground">Usuário removido</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">{formatDate(licenseKey.created_at)}</TableCell>
                      <TableCell className="px-4">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Ações da key ${licenseKey.code}`}
                            >
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onSelect={() => void copyKey(licenseKey)}>
                              <Copy /> Copiar key
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              disabled={!canRevoke || revoke.isPending}
                              onSelect={() => revoke.mutate(licenseKey.id)}
                            >
                              <Ban /> {status === "revoked" ? "Key revogada" : "Revogar key"}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between border-t px-5 py-4">
            <p className="text-xs text-muted-foreground">
              Página {Math.min(filters.page, pageCount)} de {pageCount}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={filters.page <= 1}
                onClick={() => updateFilters({ page: filters.page - 1 })}
              >
                <ChevronLeft /> Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={filters.page >= pageCount}
                onClick={() => updateFilters({ page: filters.page + 1 })}
              >
                Próxima <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      ) : (
        <div className="grid place-items-center px-6 py-16 text-center">
          <div className="grid size-12 place-items-center rounded-2xl bg-secondary">
            <KeyRound className="size-5 text-muted-foreground" />
          </div>
          <h3 className="mt-4 font-bold">
            {data && data.stats.total === 0
              ? "Nenhuma key gerada"
              : "Nenhuma key encontrada neste filtro"}
          </h3>
          <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
            {data && data.stats.total === 0
              ? "Gere uma key com duração e validade para o cliente criar a conta sozinho pela página pública."
              : "Tente buscar outro código ou selecionar outro status."}
          </p>
          {data && data.stats.total === 0 ? (
            <Button onClick={() => setDialogOpen(true)} className="mt-5 font-bold">
              <Plus /> Gerar primeira key
            </Button>
          ) : (
            <Button
              variant="outline"
              className="mt-5"
              onClick={() => {
                setSearchDraft("");
                setFilters({ query: "", status: "all", page: 1 });
              }}
            >
              Limpar filtros
            </Button>
          )}
        </div>
      )}

      {dialogOpen ? (
        <LicenseKeyFormDialog
          onClose={() => setDialogOpen(false)}
          onCreated={() => void refresh()}
        />
      ) : null}
    </section>
  );
}
