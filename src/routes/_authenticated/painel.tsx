import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useQueryErrorResetBoundary,
  useSuspenseQuery,
} from "@tanstack/react-query";
import {
  createFileRoute,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock3,
  KeyRound,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  MoreHorizontal,
  Pencil,
  PlugZap,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UsersRound,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { CheatReleasesPanel } from "@/components/cheat-releases-panel";
import { CrispyLogo } from "@/components/crispy-logo";
import { IntegrationPanel } from "@/components/integration-panel";
import { LicenseFormDialog } from "@/components/license-form-dialog";
import { LicenseKeysPanel } from "@/components/license-keys-panel";
import { gameForProduct } from "@/lib/games";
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
import { supabase } from "@/integrations/supabase/client";
import { getDashboardData, resetLicenseHwid, setLicenseActive } from "@/lib/licenses.functions";
import {
  isExpired,
  isExpiringSoon,
  type LicenseRecord,
  type LicenseStatusFilter,
} from "@/lib/license-model";

const searchSchema = z.object({
  q: z.string().default("").catch(""),
  status: z.string().default("all").catch("all"),
  page: z.number().int().default(1).catch(1),
});

const statuses: LicenseStatusFilter[] = ["all", "active", "inactive", "expired", "expiring"];

type DashboardSearch = {
  query: string;
  status: LicenseStatusFilter;
  page: number;
};

function normalizeSearch(search: { q: string; status: string; page: number }): DashboardSearch {
  return {
    query: search.q.trim().slice(0, 100),
    status: statuses.includes(search.status as LicenseStatusFilter)
      ? (search.status as LicenseStatusFilter)
      : "all",
    page: Math.max(1, Math.min(100_000, search.page)),
  };
}

function dashboardQueryOptions(search: DashboardSearch) {
  return {
    queryKey: ["dashboard", search],
    queryFn: () => getDashboardData({ data: search }),
  };
}

export const Route = createFileRoute("/_authenticated/painel")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => normalizeSearch(search),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(dashboardQueryOptions(deps)),
  head: () => ({
    meta: [
      { title: "Painel de licenças | Crispy" },
      {
        name: "description",
        content: "Gerencie usuários, HWID, validade e acesso às licenças do Crispy.",
      },
      { property: "og:title", content: "Painel de licenças | Crispy" },
      {
        property: "og:description",
        content: "Gerencie usuários, HWID, validade e acesso às licenças do Crispy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  errorComponent: DashboardError,
  notFoundComponent: () => <div className="p-8">Esta página do painel não existe.</div>,
  component: DashboardPage,
});

function DashboardError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const queryReset = useQueryErrorResetBoundary();
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="max-w-md text-center">
        <ShieldCheck className="mx-auto size-10 text-destructive" />
        <h1 className="mt-4 text-2xl font-bold">Não foi possível carregar o painel</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Verifique sua conexão e tente novamente. Suas licenças não foram alteradas.
        </p>
        <Button
          className="mt-6"
          onClick={() => {
            queryReset.reset();
            void router.invalidate();
            reset();
          }}
        >
          <RefreshCw /> Tentar novamente
        </Button>
        {error instanceof Error && error.message ? (
          <span className="sr-only">{error.message}</span>
        ) : null}
      </div>
    </main>
  );
}

function formatDate(value: string | null, includeTime = false): string {
  if (!value) return "Sem validade";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    ...(includeTime ? { timeStyle: "short" } : {}),
  }).format(new Date(value));
}

function LicenseStatus({ license }: { license: LicenseRecord }) {
  if (!license.is_active) {
    return <Badge className="border-border bg-secondary text-muted-foreground">Inativa</Badge>;
  }
  if (isExpired(license.expires_at)) {
    return (
      <Badge className="border-destructive/20 bg-destructive/10 text-destructive">Expirada</Badge>
    );
  }
  if (isExpiringSoon(license.expires_at)) {
    return (
      <Badge className="border-warning/30 bg-warning/15 text-warning-foreground">
        Expira em breve
      </Badge>
    );
  }
  return <Badge className="border-success/20 bg-success/10 text-success">Ativa</Badge>;
}

type FormState = { mode: "create" } | { mode: "edit"; license: LicenseRecord } | null;

function DashboardPage() {
  const search = normalizeSearch(Route.useSearch());
  const { data } = useSuspenseQuery(dashboardQueryOptions(search));
  const { adminUser } = Route.useRouteContext();
  const navigate = useNavigate({ from: "/painel" });
  const router = useRouter();
  const queryClient = useQueryClient();
  const [searchDraft, setSearchDraft] = useState(search.query);
  const [formState, setFormState] = useState<FormState>(null);
  const runSetActive = useServerFn(setLicenseActive);
  const runResetHwid = useServerFn(resetLicenseHwid);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    await router.invalidate();
  };

  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const result = await runSetActive({ data: { id, active } });
      if (!result.ok) throw new Error(result.message);
    },
    onSuccess: async (_result, variables) => {
      toast.success(variables.active ? "Conta ativada." : "Conta desativada.");
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });

  const resetHwid = useMutation({
    mutationFn: async (id: string) => {
      const result = await runResetHwid({ data: { id } });
      if (!result.ok) throw new Error(result.message);
    },
    onSuccess: async () => {
      toast.success("HWID redefinido.", {
        description: "O próximo login válido vinculará o novo computador.",
      });
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });

  const updateSearch = (changes: Partial<{ q: string; status: string; page: number }>) => {
    void navigate({ search: (previous) => ({ ...previous, ...changes }) });
  };

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/admin", replace: true });
  };

  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));
  const stats = [
    {
      label: "Total de usuários",
      value: data.stats.total,
      icon: UsersRound,
      detail: "licenças cadastradas",
    },
    {
      label: "Licenças ativas",
      value: data.stats.active,
      icon: UserCheck,
      detail: "acesso liberado",
    },
    {
      label: "Expirando em 7 dias",
      value: data.stats.expiring,
      icon: Clock3,
      detail: "exigem atenção",
    },
    {
      label: "Contas inativas",
      value: data.stats.inactive,
      icon: UserX,
      detail: "acesso bloqueado",
    },
  ];

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/8 bg-[#081b36] px-5 py-6 text-sidebar-foreground lg:flex">
        <CrispyLogo inverse className="px-2" />
        <div className="mt-10 px-3 font-mono text-[9px] uppercase tracking-[0.2em] text-sidebar-foreground/35">
          Gerenciamento
        </div>
        <nav className="mt-3 space-y-1">
          <button className="btn-premium flex w-full items-center gap-3 px-3 py-3 text-left text-sm font-semibold">
            <LayoutDashboard className="size-4" /> Visão geral
          </button>
          <button
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-sidebar-foreground/55 transition-colors hover:bg-white/[0.06] hover:text-sidebar-foreground"
            onClick={() => document.getElementById("keys")?.scrollIntoView({ behavior: "smooth" })}
          >
            <KeyRound className="size-4" /> Keys de ativação
          </button>
          <button
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-sidebar-foreground/55 transition-colors hover:bg-white/[0.06] hover:text-sidebar-foreground"
            onClick={() =>
              document.getElementById("integracao")?.scrollIntoView({ behavior: "smooth" })
            }
          >
            <PlugZap className="size-4" /> Integração
          </button>
        </nav>
        <div className="glass-panel-soft mt-auto p-3">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <ShieldCheck className="size-4 text-primary" /> Administrador
          </div>
          <p className="mt-2 truncate text-xs text-sidebar-foreground/45" title={adminUser.email}>
            {adminUser.email}
          </p>
          <button
            onClick={signOut}
            className="mt-3 flex items-center gap-2 text-xs text-sidebar-foreground/50 transition-colors hover:text-primary"
          >
            <LogOut className="size-3.5" /> Sair do painel
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="flex items-center justify-between border-b border-white/8 bg-[#07162c] px-5 py-4 lg:hidden">
          <CrispyLogo />
          <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sair do painel">
            <LogOut />
          </Button>
        </header>

        <main className="mx-auto max-w-[1500px] space-y-7 p-5 sm:p-8 lg:p-10">
          <section className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
            <div className="min-w-0">
              <div className="mb-3 flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-success">
                <span className="size-1.5 rounded-full bg-success" /> Painel administrativo
              </div>
              <h1 className="text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">
                Visão geral
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Controle quem acessa o Crispy, em qual dispositivo e até quando.
              </p>
            </div>
            <Button
              onClick={() => setFormState({ mode: "create" })}
              className="h-11 shrink-0 px-3 font-bold sm:px-5"
            >
              <Plus /> <span className="hidden sm:inline">Novo usuário</span>
              <span className="sm:hidden">Novo</span>
            </Button>
          </section>

          <section
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
            aria-label="Resumo das licenças"
          >
            {stats.map((stat) => (
              <article key={stat.label} className="glass-panel-soft p-5">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs font-semibold text-muted-foreground">{stat.label}</p>
                  <div className="grid size-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.06]">
                    <stat.icon className="size-4 text-foreground/65" />
                  </div>
                </div>
                <div className="mt-3 font-mono text-3xl font-bold tracking-[-0.06em]">
                  {String(stat.value).padStart(2, "0")}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{stat.detail}</p>
              </article>
            ))}
          </section>

          <section className="glass-panel overflow-hidden">
            <div className="flex flex-col gap-4 border-b border-white/10 p-5 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <UsersRound className="size-5" /> Usuários e licenças
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {data.total}{" "}
                  {data.total === 1 ? "resultado encontrado" : "resultados encontrados"}
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <form
                  className="relative"
                  onSubmit={(event) => {
                    event.preventDefault();
                    updateSearch({ q: searchDraft.trim(), page: 1 });
                  }}
                >
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchDraft}
                    onChange={(event) => setSearchDraft(event.target.value)}
                    placeholder="Buscar usuário"
                    className="h-10 w-full pl-9 sm:w-64"
                    aria-label="Buscar usuário"
                  />
                </form>
                <Select
                  value={search.status}
                  onValueChange={(status) => updateSearch({ status, page: 1 })}
                >
                  <SelectTrigger className="h-10 w-full sm:w-48" aria-label="Filtrar por status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os status</SelectItem>
                    <SelectItem value="active">Ativas</SelectItem>
                    <SelectItem value="inactive">Inativas</SelectItem>
                    <SelectItem value="expired">Expiradas</SelectItem>
                    <SelectItem value="expiring">Expirando em breve</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {data.licenses.length ? (
              <>
                <Table>
                  <TableHeader>
                    <TableRow className="bg-white/[0.04] hover:bg-white/[0.04]">
                      <TableHead className="px-5 py-4 text-[10px] uppercase tracking-wider">
                        Usuário
                      </TableHead>
                      <TableHead className="text-[10px] uppercase tracking-wider">Status</TableHead>
                      <TableHead className="text-[10px] uppercase tracking-wider">HWID</TableHead>
                      <TableHead className="text-[10px] uppercase tracking-wider">
                        Expiração
                      </TableHead>
                      <TableHead className="text-[10px] uppercase tracking-wider">
                        Último login
                      </TableHead>
                      <TableHead className="w-14 px-4">
                        <span className="sr-only">Ações</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.licenses.map((license) => (
                      <TableRow key={license.id}>
                        <TableCell className="px-5 py-4">
                          <div className="font-semibold">{license.username}</div>
                          <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                            {gameForProduct(license.product)?.shortName ?? license.product} ·{" "}
                            {license.login_count} logins
                          </div>
                        </TableCell>
                        <TableCell>
                          <LicenseStatus license={license} />
                        </TableCell>
                        <TableCell>
                          {license.hwid ? (
                            <code
                              className="block max-w-36 truncate rounded bg-secondary px-2 py-1 font-mono text-[10px]"
                              title={license.hwid}
                            >
                              {license.hwid}
                            </code>
                          ) : (
                            <span className="text-xs text-muted-foreground">Não vinculado</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">{formatDate(license.expires_at)}</TableCell>
                        <TableCell>
                          <div className="text-xs">
                            {license.last_login_at
                              ? formatDate(license.last_login_at, true)
                              : "Nunca"}
                          </div>
                          {license.last_version ? (
                            <div className="mt-1 font-mono text-[10px] text-muted-foreground">
                              v{license.last_version}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="px-4">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Ações de ${license.username}`}
                              >
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              <DropdownMenuItem
                                onSelect={() => setFormState({ mode: "edit", license })}
                              >
                                <Pencil /> Editar usuário
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={!license.hwid || resetHwid.isPending}
                                onSelect={() => resetHwid.mutate(license.id)}
                              >
                                <KeyRound /> Redefinir HWID
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                disabled={toggle.isPending}
                                onSelect={() =>
                                  toggle.mutate({ id: license.id, active: !license.is_active })
                                }
                              >
                                <Power /> {license.is_active ? "Desativar conta" : "Ativar conta"}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="flex items-center justify-between border-t px-5 py-4">
                  <p className="text-xs text-muted-foreground">
                    Página {Math.min(search.page, pageCount)} de {pageCount}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={search.page <= 1}
                      onClick={() => updateSearch({ page: search.page - 1 })}
                    >
                      <ChevronLeft /> Anterior
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={search.page >= pageCount}
                      onClick={() => updateSearch({ page: search.page + 1 })}
                    >
                      Próxima <ChevronRight />
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid place-items-center px-6 py-16 text-center">
                <div className="grid size-12 place-items-center rounded-2xl bg-secondary">
                  <UsersRound className="size-5 text-muted-foreground" />
                </div>
                <h3 className="mt-4 font-bold">
                  {data.stats.total === 0
                    ? "Nenhum usuário cadastrado"
                    : "Nenhum resultado neste filtro"}
                </h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                  {data.stats.total === 0
                    ? "Cadastre o primeiro usuário para liberar o acesso pelo login do Crispy."
                    : "Tente buscar outro usuário ou selecionar outro status."}
                </p>
                {data.stats.total === 0 ? (
                  <Button
                    onClick={() => setFormState({ mode: "create" })}
                    className="mt-5 font-bold"
                  >
                    <Plus /> Cadastrar primeiro usuário
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearchDraft("");
                      updateSearch({ q: "", status: "all", page: 1 });
                    }}
                    className="mt-5"
                  >
                    Limpar filtros
                  </Button>
                )}
              </div>
            )}
          </section>

          <CheatReleasesPanel />
          <LicenseKeysPanel />
          <IntegrationPanel />
          <footer className="flex items-center justify-between gap-4 pb-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
            <span>Crispy / License Control</span>
            <span className="flex items-center gap-1.5">
              <Activity className="size-3" /> Dados protegidos por permissão
            </span>
          </footer>
        </main>
      </div>

      {formState ? (
        <LicenseFormDialog
          key={formState.mode === "edit" ? formState.license.id : "create"}
          {...(formState.mode === "edit" ? { license: formState.license } : {})}
          onClose={() => setFormState(null)}
          onSaved={() => void refresh()}
        />
      ) : null}
      {toggle.isPending || resetHwid.isPending ? (
        <LoaderCircle
          className="pointer-events-none fixed bottom-5 right-5 size-5 animate-spin text-primary"
          aria-label="Salvando alteração"
        />
      ) : null}
    </div>
  );
}
