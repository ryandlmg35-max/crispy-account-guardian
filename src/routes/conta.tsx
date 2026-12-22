import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Crown,
  Download,
  Gamepad2,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Monitor,
  Newspaper,
  Play,
  RefreshCw,
  ShieldCheck,
  Snowflake,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { ClientPlansPanel } from "@/components/client-plans-panel";
import { CrispyLogo } from "@/components/crispy-logo";
import { GameHub } from "@/components/game-hub";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  changeAccountPassword,
  freezeAccount,
  getAccountOverview,
  redeemAccountKey,
  unfreezeAccount,
} from "@/lib/account.functions";
import type { AccountOverview, AccountStatus } from "@/lib/account-model";
import { clearClientToken, readClientToken } from "@/lib/client-storage";
import { CHEAT_DOWNLOAD } from "@/lib/download-info";
import { requestR6LaunchTicket } from "@/lib/games.functions";
import { LAUNCHER_DOWNLOAD, gameById, gameIdFromProduct } from "@/lib/games";
import { NEWS_ENTRIES, formatNewsDate } from "@/lib/news";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/conta")({
  head: () => ({
    meta: [
      { title: "Minha conta | Crispy" },
      {
        name: "description",
        content:
          "Perfil, planos, download do Crispy.exe, notícias, resgate de key e congelamento da licença Crispy.",
      },
      { property: "og:title", content: "Minha conta | Crispy" },
      {
        property: "og:description",
        content:
          "Perfil, planos, download do Crispy.exe, notícias, resgate de key e congelamento da licença Crispy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AccountPage,
});

type TabKey = "jogos" | "perfil" | "planos" | "resgate" | "download" | "noticias";

const TABS: Array<{ key: TabKey; label: string; icon: LucideIcon }> = [
  { key: "jogos", label: "Jogos", icon: Gamepad2 },
  { key: "perfil", label: "Visão geral", icon: UserRound },
  { key: "planos", label: "Planos", icon: Crown },
  { key: "resgate", label: "Resgatar key", icon: KeyRound },
  { key: "download", label: "Baixar cheat", icon: Download },
  { key: "noticias", label: "Notícias", icon: Newspaper },
];

function formatDate(value: string | null, includeTime = false): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    ...(includeTime ? { timeStyle: "short" } : {}),
  }).format(date);
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} bytes`;
}

function formatRemaining(expiresAt: string | null, serverNow: string): string {
  if (!expiresAt) return "Sem prazo (vitalícia)";
  const diff = Date.parse(expiresAt) - Date.parse(serverNow);
  if (!Number.isFinite(diff)) return "—";
  if (diff <= 0) return "Expirada";
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  if (days > 0) return `${days} ${days === 1 ? "dia" : "dias"} e ${hours} h`;
  const minutes = Math.max(1, Math.floor((diff % 3_600_000) / 60_000));
  return hours > 0 ? `${hours} h e ${minutes} min` : `${minutes} min`;
}

function statusMeta(status: AccountStatus): { label: string; className: string } {
  switch (status) {
    case "active":
      return { label: "Ativa", className: "border-primary/30 bg-primary/10 text-primary" };
    case "frozen":
      return { label: "Congelada", className: "border-success/30 bg-success/10 text-success" };
    case "expired":
      return {
        label: "Expirada",
        className: "border-destructive/30 bg-destructive/10 text-destructive",
      };
    case "inactive":
      return { label: "Desativada", className: "border-border bg-secondary text-muted-foreground" };
  }
}

function LoadingScreen({ label }: { label: string }) {
  return (
    <main className="grid min-h-screen place-items-center px-6">
      <div className="flex flex-col items-center gap-5 text-center">
        <CrispyLogo />
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin text-primary" /> {label}
        </div>
      </div>
    </main>
  );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center px-6">
      <div className="glass-panel w-full max-w-md p-8 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive">
          <AlertTriangle className="size-6" />
        </div>
        <h1 className="mt-5 text-xl font-bold">Não foi possível carregar sua conta</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{message}</p>
        <Button className="mt-6 font-bold" onClick={onRetry}>
          <RefreshCw /> Tentar novamente
        </Button>
      </div>
    </main>
  );
}

function AccountPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("jogos");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const [confirmFreeze, setConfirmFreeze] = useState(false);
  const [redeemKey, setRedeemKey] = useState("");
  const [redeemError, setRedeemError] = useState("");
  const [lastRedeem, setLastRedeem] = useState<{
    message: string;
    newExpiresAt?: string | null;
  } | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [pendingLaunchUrl, setPendingLaunchUrl] = useState<string | null>(null);

  const runOverview = useServerFn(getAccountOverview);
  const runChangePassword = useServerFn(changeAccountPassword);
  const runFreeze = useServerFn(freezeAccount);
  const runUnfreeze = useServerFn(unfreezeAccount);
  const runRedeem = useServerFn(redeemAccountKey);
  const runLaunchTicket = useServerFn(requestR6LaunchTicket);

  useEffect(() => {
    let cancelled = false;
    const resolveSession = async () => {
      const stored = readClientToken();
      if (stored) {
        if (!cancelled) {
          setToken(stored);
          setAuthChecked(true);
        }
        return;
      }
      try {
        const { data, error } = await supabase.auth.getUser();
        if (!error && data.user) {
          const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", {
            _user_id: data.user.id,
            _role: "admin",
          });
          if (!roleError && isAdmin) {
            if (!cancelled) {
              setAdminEmail(data.user.email ?? "Administrador");
              setAuthChecked(true);
            }
            return;
          }
        }
      } catch {
        // Sem sessão administrativa válida: volta ao login.
      }
      if (!cancelled) void navigate({ to: "/entrar", replace: true });
    };
    void resolveSession();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const overviewQuery = useQuery({
    queryKey: ["client-account", token],
    queryFn: () => runOverview({ data: { token: token ?? "" } }),
    enabled: Boolean(token),
    retry: false,
  });

  const expireSession = (message: string) => {
    clearClientToken();
    queryClient.clear();
    toast.error(message);
    void navigate({ to: "/entrar", replace: true });
  };

  const overviewData = overviewQuery.data;
  useEffect(() => {
    if (overviewData && !overviewData.ok && overviewData.sessionExpired) {
      clearClientToken();
      queryClient.clear();
      void navigate({ to: "/entrar", replace: true });
    }
  }, [overviewData, navigate, queryClient]);

  const passwordMutation = useMutation({
    mutationFn: async (input: { currentPassword: string; newPassword: string }) => {
      if (!token) throw new Error("Sessão expirada. Entre novamente.");
      return runChangePassword({ data: { token, ...input } });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        if (result.sessionExpired) return expireSession(result.message);
        setPasswordError(result.message);
        return;
      }
      setPasswordError("");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success(result.message);
    },
    onError: (error) =>
      setPasswordError(
        error instanceof Error ? error.message : "Não foi possível alterar a senha.",
      ),
  });

  const freezeMutation = useMutation({
    mutationFn: async () => {
      if (!token) throw new Error("Sessão expirada. Entre novamente.");
      return runFreeze({ data: { token } });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        if (result.sessionExpired) return expireSession(result.message);
        toast.error(result.message);
        return;
      }
      setConfirmFreeze(false);
      toast.success(result.message);
      void queryClient.invalidateQueries({ queryKey: ["client-account"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível congelar a licença."),
  });

  const unfreezeMutation = useMutation({
    mutationFn: async () => {
      if (!token) throw new Error("Sessão expirada. Entre novamente.");
      return runUnfreeze({ data: { token } });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        if (result.sessionExpired) return expireSession(result.message);
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      void queryClient.invalidateQueries({ queryKey: ["client-account"] });
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Não foi possível descongelar a licença.",
      ),
  });

  const redeemMutation = useMutation({
    mutationFn: async (key: string) => {
      if (!token) throw new Error("Sessão expirada. Entre novamente.");
      return runRedeem({ data: { token, key } });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        if (result.sessionExpired) return expireSession(result.message);
        setRedeemError(result.message);
        return;
      }
      setRedeemError("");
      setRedeemKey("");
      setLastRedeem({ message: result.message, newExpiresAt: result.newExpiresAt ?? null });
      toast.success(result.message);
      void queryClient.invalidateQueries({ queryKey: ["client-account"] });
    },
    onError: (error) =>
      setRedeemError(error instanceof Error ? error.message : "Não foi possível resgatar a key."),
  });

  const launchMutation = useMutation({
    mutationFn: async () => {
      if (!token) throw new Error("Sessão expirada. Entre novamente.");
      return runLaunchTicket({ data: { token } });
    },
    onSuccess: (result) => {
      if (!result.ok) {
        if (result.sessionExpired) return expireSession(result.message);
        toast.error(result.message);
        return;
      }
      setPendingLaunchUrl(result.launchUrl);
      window.location.href = result.launchUrl;
      toast.success("Abrindo o Crispy R6...", {
        description: `Se nada acontecer, baixe o ${LAUNCHER_DOWNLOAD.fileName} uma vez para registrar o protocolo.`,
      });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível iniciar o R6."),
  });

  const launchR6 = () => {
    if (launchMutation.isPending) return;
    launchMutation.mutate();
  };

  const logout = () => {
    clearClientToken();
    if (adminEmail) void supabase.auth.signOut();
    setAdminEmail(null);
    setToken(null);
    queryClient.clear();
    void navigate({ to: "/entrar", replace: true });
  };

  const submitPassword = (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordError("");
    if (!currentPassword) return setPasswordError("Informe sua senha atual.");
    if (newPassword.length < 6)
      return setPasswordError("A nova senha deve ter pelo menos 6 caracteres.");
    if (newPassword !== confirmNewPassword)
      return setPasswordError("As senhas novas não são iguais.");
    passwordMutation.mutate({ currentPassword, newPassword });
  };

  const submitRedeem = (event: React.FormEvent) => {
    event.preventDefault();
    setRedeemError("");
    setLastRedeem(null);
    if (!redeemKey.trim()) return setRedeemError("Informe a key de renovação.");
    redeemMutation.mutate(redeemKey.trim());
  };

  const copyHash = async () => {
    try {
      await navigator.clipboard.writeText(CHEAT_DOWNLOAD.sha256);
      setCopiedHash(true);
      toast.success("SHA-256 copiado.");
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      toast.error("Não foi possível copiar o hash.");
    }
  };

  const isAdmin = adminEmail !== null && !token;

  if (!token && !isAdmin) {
    return (
      <LoadingScreen
        label={authChecked ? "Redirecionando para o login..." : "Verificando seu acesso..."}
      />
    );
  }

  let account: AccountOverview;
  if (isAdmin) {
    account = {
      username: adminEmail ?? "Administrador",
      product: "crispy",
      status: "active",
      isActive: true,
      isFrozen: false,
      isExpired: false,
      frozenSince: null,
      freezeCount: 0,
      freezeLimit: 3,
      remainingFreezes: 0,
      expiresAt: null,
      hwid: null,
      lastLoginAt: null,
      lastVersion: null,
      loginCount: 0,
      createdAt: new Date().toISOString(),
      serverNow: new Date().toISOString(),
    };
  } else {
    if (overviewQuery.isPending) return <LoadingScreen label="Carregando sua conta..." />;
    if (
      overviewQuery.isError ||
      !overviewData ||
      (!overviewData.ok && !overviewData.sessionExpired)
    ) {
      return (
        <ErrorScreen
          message={
            overviewQuery.isError
              ? "Verifique sua conexão e tente novamente."
              : overviewData && !overviewData.ok
                ? overviewData.message
                : "Resposta inesperada do servidor."
          }
          onRetry={() => void overviewQuery.refetch()}
        />
      );
    }
    if (!overviewData.ok) return <LoadingScreen label="Redirecionando para o login..." />;
    account = overviewData.account;
  }
  const accountGame = gameById(gameIdFromProduct(account.product) ?? "cs2");
  const status = isAdmin
    ? { label: "Administrador", className: "border-primary/30 bg-primary/10 text-primary" }
    : statusMeta(account.status);
  const freezeDots = isAdmin
    ? []
    : Array.from({ length: account.freezeLimit }, (_, index) => index < account.freezeCount);
  const visibleTabs = isAdmin
    ? TABS.filter((tab) => tab.key !== "resgate" && tab.key !== "planos")
    : TABS;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[oklch(0.07_0.02_264_/_0.62)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <button
            type="button"
            onClick={() => setActiveTab("jogos")}
            className="cursor-pointer text-left"
            aria-label="Ir para a biblioteca de jogos"
          >
            <CrispyLogo />
          </button>
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold backdrop-blur-md sm:flex">
              <UserRound className="size-3.5 text-primary" />
              <span className="max-w-40 truncate">{account.username}</span>
            </div>
            <Button variant="outline" size="sm" onClick={logout} className="h-9">
              <LogOut /> Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:py-10">
        <section className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
              Área do cliente
            </p>
            <h1 className="text-shine text-3xl font-extrabold tracking-[-0.04em] sm:text-4xl">
              Olá, {account.username}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {isAdmin
                ? "Baixe o executável, acompanhe as novidades e acesse o painel administrativo."
                : `Gerencie sua licença, abra seus jogos e acompanhe as novidades do Crispy.`}
            </p>
          </div>
          <Badge className={cn("h-8 w-fit border px-3 text-xs font-bold", status.className)}>
            {status.label}
          </Badge>
        </section>

        <section className="mb-6 grid gap-3 sm:grid-cols-3">
          {isAdmin ? (
            <>
              <QuickAction
                icon={ShieldCheck}
                label="Painel administrativo"
                detail="Gerenciar keys e contas"
                onClick={() => void navigate({ to: "/painel" })}
              />
              <QuickAction
                icon={Download}
                label="Baixar Crispy.exe"
                detail={`Versão v${CHEAT_DOWNLOAD.version}`}
                onClick={() => setActiveTab("download")}
              />
              <QuickAction
                icon={Newspaper}
                label="Notícias"
                detail="Novidades e atualizações"
                onClick={() => setActiveTab("noticias")}
              />
            </>
          ) : accountGame.id === "r6" ? (
            <>
              <QuickAction
                icon={Play}
                label="Iniciar R6"
                detail="Abrir o cheat"
                accent
                onClick={launchR6}
              />
              <QuickAction
                icon={KeyRound}
                label="Resgatar key R6"
                detail="Renove com uma key R6"
                onClick={() => setActiveTab("resgate")}
              />
              <QuickAction
                icon={Download}
                label={LAUNCHER_DOWNLOAD.fileName}
                detail={`Painel R6 v${LAUNCHER_DOWNLOAD.version}`}
                onClick={() => setActiveTab("download")}
              />
            </>
          ) : (
            <>
              <QuickAction
                icon={KeyRound}
                label="Resgatar key"
                detail="Renove com uma key CRISPY"
                accent
                onClick={() => setActiveTab("resgate")}
              />
              <QuickAction
                icon={Crown}
                label="Planos Crispy"
                detail="Diário, semanal e mensal"
                onClick={() => setActiveTab("planos")}
              />
              <QuickAction
                icon={Download}
                label="Baixar Crispy.exe"
                detail={`Versão v${CHEAT_DOWNLOAD.version}`}
                onClick={() => setActiveTab("download")}
              />
            </>
          )}
        </section>

        {pendingLaunchUrl ? (
          <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#ff9f43]/35 bg-[#ff9f43]/10 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-3">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#ffb366]" />
              <div>
                O navegador tentou abrir o <strong>{LAUNCHER_DOWNLOAD.fileName}</strong>. Se nada
                abriu, baixe e execute o painel R6 uma vez para registrar o protocolo.
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="h-9 font-bold"
                onClick={() => {
                  window.location.href = pendingLaunchUrl;
                }}
              >
                <Play /> Abrir de novo
              </Button>
              <Button asChild size="sm" variant="outline" className="h-9 font-semibold">
                <a href={LAUNCHER_DOWNLOAD.href} download={LAUNCHER_DOWNLOAD.fileName}>
                  <Download /> Baixar {LAUNCHER_DOWNLOAD.fileName}
                </a>
              </Button>
            </div>
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <nav className="glass-panel-soft flex gap-2 overflow-x-auto p-2 lg:sticky lg:top-24 lg:flex-col lg:overflow-visible lg:p-3">
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-3 text-left text-sm font-semibold transition-colors lg:w-full",
                      active
                        ? "btn-premium"
                        : "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
            {isAdmin ? (
              <div className="glass-panel-soft mt-4 hidden p-4 text-sidebar-foreground lg:block">
                <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-sidebar-foreground/45">
                  <ShieldCheck className="size-3.5 text-primary" /> Acesso administrativo
                </div>
                <div className="mt-2 break-all text-sm font-bold">{account.username}</div>
                <Button asChild variant="secondary" size="sm" className="mt-3 h-9 w-full font-bold">
                  <Link to="/painel">Ir para o painel</Link>
                </Button>
              </div>
            ) : (
              <div className="glass-panel-soft mt-4 hidden p-4 text-sidebar-foreground lg:block">
                <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-sidebar-foreground/45">
                  <Clock3 className="size-3.5 text-primary" /> Prazo da licença
                </div>
                <div className="mt-2 text-sm font-bold">
                  {account.expiresAt ? formatDate(account.expiresAt) : "Sem prazo"}
                </div>
                <div className="mt-1 text-xs text-sidebar-foreground/55">
                  {account.isFrozen
                    ? "Congelada — prazo pausado"
                    : formatRemaining(account.expiresAt, account.serverNow)}
                </div>
                <div className="mt-3 flex items-center gap-1.5">
                  {freezeDots.map((used, index) => (
                    <span
                      key={index}
                      className={cn(
                        "h-1.5 flex-1 rounded-full",
                        used ? "bg-primary" : "bg-white/10",
                      )}
                    />
                  ))}
                </div>
                <div className="mt-2 text-[11px] text-sidebar-foreground/45">
                  {account.freezeCount} de {account.freezeLimit} congelamentos usados
                </div>
              </div>
            )}
          </aside>

          <div className="min-w-0">
            {activeTab === "jogos" ? (
              <GameHub
                account={account}
                isAdmin={isAdmin}
                launchBusy={launchMutation.isPending}
                onGoToDownload={() => setActiveTab("download")}
                onLaunchR6={launchR6}
              />
            ) : null}

            {activeTab === "perfil" ? (
              isAdmin ? (
                <section className="glass-panel overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
                    <div className="flex items-center gap-3">
                      <div className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                        <ShieldCheck className="size-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold">Conta administrativa</h2>
                        <p className="text-xs text-muted-foreground">
                          Acesso de administrador ao Crispy
                        </p>
                      </div>
                    </div>
                    <Badge className="border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                      Administrador
                    </Badge>
                  </div>
                  <div className="grid gap-4 p-5 sm:grid-cols-2">
                    <InfoTile icon={UserRound} label="E-mail" value={account.username} />
                    <InfoTile icon={ShieldCheck} label="Permissão" value="Administrador" />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 border-t px-5 py-5">
                    <Button asChild className="h-11 font-bold">
                      <Link to="/painel">
                        Abrir painel administrativo <ArrowRight />
                      </Link>
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      Conta administrativa sem licença de cliente.
                    </span>
                  </div>
                </section>
              ) : (
                <div className="space-y-6">
                  <section className="glass-panel overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
                      <div className="flex items-center gap-3">
                        <div className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                          <UserRound className="size-5" />
                        </div>
                        <div>
                          <h2 className="text-lg font-bold">Informações da licença</h2>
                          <p className="text-xs text-muted-foreground">
                            Dados vinculados à sua conta Crispy
                          </p>
                        </div>
                      </div>
                      <Badge
                        className={cn(
                          "border px-2.5 py-0.5 text-[11px] font-bold",
                          status.className,
                        )}
                      >
                        {status.label}
                      </Badge>
                    </div>

                    {account.status === "expired" ? (
                      <div className="mx-5 mt-5 flex gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-foreground">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                        <div>
                          Sua licença expirou. Vá até a aba{" "}
                          <button
                            type="button"
                            className="cursor-pointer font-semibold text-primary underline underline-offset-2"
                            onClick={() => setActiveTab("resgate")}
                          >
                            Resgatar key
                          </button>{" "}
                          e informe uma key de renovação para voltar a usar o Crispy.
                        </div>
                      </div>
                    ) : null}
                    {account.isFrozen ? (
                      <div className="mx-5 mt-5 flex flex-col gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex gap-3">
                          <Snowflake className="mt-0.5 size-4 shrink-0 text-success" />
                          <div>
                            Licença congelada desde {formatDate(account.frozenSince, true)}. O prazo
                            está pausado e o Crispy.exe não consegue entrar até você descongelar.
                          </div>
                        </div>
                        <Button
                          size="sm"
                          className="h-9 shrink-0 font-bold"
                          disabled={unfreezeMutation.isPending}
                          onClick={() => unfreezeMutation.mutate()}
                        >
                          {unfreezeMutation.isPending ? (
                            <LoaderCircle className="animate-spin" />
                          ) : (
                            <Snowflake />
                          )}
                          Descongelar
                        </Button>
                      </div>
                    ) : null}
                    {account.status === "inactive" ? (
                      <div className="mx-5 mt-5 flex gap-3 glass-inset p-4 text-sm text-muted-foreground">
                        <LockKeyhole className="mt-0.5 size-4 shrink-0" />
                        Sua conta está desativada. Entre em contato com o suporte para mais
                        informações.
                      </div>
                    ) : null}

                    <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
                      <InfoTile icon={UserRound} label="Usuário" value={account.username} />
                      <InfoTile
                        icon={CalendarDays}
                        label="Validade"
                        value={
                          account.expiresAt
                            ? formatDate(account.expiresAt)
                            : "Sem prazo (vitalícia)"
                        }
                      />
                      <InfoTile
                        icon={Clock3}
                        label="Tempo restante"
                        value={
                          account.isFrozen
                            ? "Pausado enquanto congelada"
                            : formatRemaining(account.expiresAt, account.serverNow)
                        }
                      />
                      <InfoTile
                        icon={Snowflake}
                        label="Congelamentos"
                        value={`${account.freezeCount} de ${account.freezeLimit} usados`}
                      />
                      <InfoTile
                        icon={Monitor}
                        label="HWID vinculado"
                        value={account.hwid ?? "Ainda não vinculado"}
                        mono
                      />
                      <InfoTile
                        icon={ShieldCheck}
                        label="Último login no cheat"
                        value={
                          account.lastLoginAt
                            ? formatDate(account.lastLoginAt, true)
                            : "Nenhum login registrado"
                        }
                      />
                      <InfoTile
                        icon={KeyRound}
                        label="Total de logins"
                        value={String(account.loginCount)}
                      />
                      <InfoTile
                        icon={LockKeyhole}
                        label="Versão usada"
                        value={account.lastVersion ? `v${account.lastVersion}` : "—"}
                      />
                      <InfoTile
                        icon={CalendarDays}
                        label="Conta criada em"
                        value={formatDate(account.createdAt)}
                      />
                    </div>
                  </section>

                  <section className="glass-panel border-primary/30 p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                          <KeyRound className="size-5" />
                        </div>
                        <div>
                          <h2 className="text-lg font-bold">Resgatar key rapidamente</h2>
                          <p className="text-xs text-muted-foreground">
                            Já tem uma key? Cole aqui e some o tempo direto na sua licença
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 font-semibold"
                        onClick={() => setActiveTab("planos")}
                      >
                        <Crown /> Ver planos
                      </Button>
                    </div>
                    <form
                      onSubmit={submitRedeem}
                      className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
                    >
                      <div className="flex-1 space-y-2">
                        <Label htmlFor="quick-redeem-key">
                          {accountGame.id === "r6" ? "Key R6" : "Key Crispy"}
                        </Label>
                        <Input
                          id="quick-redeem-key"
                          value={redeemKey}
                          onChange={(event) => {
                            setRedeemKey(event.target.value);
                            if (redeemError) setRedeemError("");
                          }}
                          placeholder={accountGame.keyExample}
                          autoComplete="off"
                          spellCheck={false}
                          maxLength={64}
                          required
                          className="h-12 font-mono uppercase"
                        />
                      </div>
                      <Button
                        type="submit"
                        className="h-12 shrink-0 px-5 font-bold"
                        disabled={redeemMutation.isPending}
                      >
                        {redeemMutation.isPending ? (
                          <LoaderCircle className="animate-spin" />
                        ) : (
                          <KeyRound />
                        )}
                        Resgatar
                      </Button>
                    </form>
                    {redeemError ? (
                      <p
                        role="alert"
                        className="mt-3 rounded-xl border border-destructive/35 bg-destructive/12 px-3.5 py-2.5 text-sm text-destructive"
                      >
                        {redeemError}
                      </p>
                    ) : null}
                    {lastRedeem ? (
                      <div className="mt-3 flex gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-foreground">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                        <div>
                          <div className="font-semibold">{lastRedeem.message}</div>
                          {lastRedeem.newExpiresAt ? (
                            <div className="mt-1 text-xs text-muted-foreground">
                              Nova validade: {formatDate(lastRedeem.newExpiresAt)}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                    <p className="mt-3 text-xs text-muted-foreground">
                      Ainda não tem key? Veja os planos diário, semanal e mensal na aba{" "}
                      <button
                        type="button"
                        className="cursor-pointer font-semibold text-primary underline underline-offset-2"
                        onClick={() => setActiveTab("planos")}
                      >
                        Planos
                      </button>
                      .
                    </p>
                  </section>

                  <section className="glass-panel p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="grid size-11 place-items-center rounded-xl border border-success/25 bg-success/12 text-success">
                          <Snowflake className="size-5" />
                        </div>
                        <div>
                          <h2 className="text-lg font-bold">Congelar licença</h2>
                          <p className="text-xs text-muted-foreground">
                            Pause o prazo da sua licença quando não estiver usando o Crispy
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {freezeDots.map((used, index) => (
                          <span
                            key={index}
                            className={cn(
                              "size-2.5 rounded-full",
                              used ? "bg-primary" : "border border-border bg-secondary",
                            )}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="mt-4 text-sm leading-6 text-muted-foreground">
                      Enquanto a licença estiver congelada, o tempo restante não é descontado e o
                      login no Crispy.exe fica bloqueado. Ao descongelar, todo o tempo que passou
                      congelada é devolvido ao seu prazo. Você pode fazer isso até{" "}
                      <strong className="text-foreground">
                        {account.freezeLimit} vezes por licença
                      </strong>
                      ; cada congelamento conta mesmo depois de descongelado.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      {account.isFrozen ? (
                        <Button
                          className="h-11 font-bold"
                          disabled={unfreezeMutation.isPending}
                          onClick={() => unfreezeMutation.mutate()}
                        >
                          {unfreezeMutation.isPending ? (
                            <LoaderCircle className="animate-spin" />
                          ) : (
                            <Snowflake />
                          )}
                          Descongelar licença
                        </Button>
                      ) : (
                        <Button
                          className="h-11 font-bold"
                          variant={confirmFreeze ? "outline" : "default"}
                          disabled={
                            freezeMutation.isPending ||
                            account.remainingFreezes <= 0 ||
                            account.status !== "active" ||
                            !account.expiresAt
                          }
                          onClick={() => setConfirmFreeze(true)}
                        >
                          <Snowflake /> Congelar licença
                        </Button>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {account.isFrozen
                          ? "A contagem continua pausada até você descongelar."
                          : account.remainingFreezes > 0
                            ? `${account.remainingFreezes} ${account.remainingFreezes === 1 ? "congelamento restante" : "congelamentos restantes"}`
                            : "Limite de 3 congelamentos atingido"}
                      </span>
                    </div>
                    {confirmFreeze && !account.isFrozen ? (
                      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          Confirmar congelamento? Isso usa 1 dos seus {account.freezeLimit}{" "}
                          congelamentos e bloqueia o login no Crispy.exe até você descongelar.
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-9"
                            onClick={() => setConfirmFreeze(false)}
                          >
                            Cancelar
                          </Button>
                          <Button
                            size="sm"
                            className="h-9 font-bold"
                            disabled={freezeMutation.isPending}
                            onClick={() => freezeMutation.mutate()}
                          >
                            {freezeMutation.isPending ? (
                              <LoaderCircle className="animate-spin" />
                            ) : (
                              <Snowflake />
                            )}
                            Confirmar
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </section>

                  <section className="glass-panel p-5 sm:p-6">
                    <div className="flex items-center gap-3">
                      <div className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                        <LockKeyhole className="size-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold">Alterar senha</h2>
                        <p className="text-xs text-muted-foreground">
                          A mesma senha usada para entrar no site e no Crispy.exe
                        </p>
                      </div>
                    </div>
                    <form onSubmit={submitPassword} className="mt-5 grid gap-4 sm:grid-cols-3">
                      <div className="space-y-2">
                        <Label htmlFor="account-current-password">Senha atual</Label>
                        <Input
                          id="account-current-password"
                          type="password"
                          value={currentPassword}
                          onChange={(event) => setCurrentPassword(event.target.value)}
                          autoComplete="current-password"
                          maxLength={256}
                          required
                          className="h-11"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="account-new-password">Nova senha</Label>
                        <Input
                          id="account-new-password"
                          type="password"
                          value={newPassword}
                          onChange={(event) => setNewPassword(event.target.value)}
                          autoComplete="new-password"
                          maxLength={256}
                          required
                          className="h-11"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="account-confirm-password">Confirmar nova senha</Label>
                        <Input
                          id="account-confirm-password"
                          type="password"
                          value={confirmNewPassword}
                          onChange={(event) => setConfirmNewPassword(event.target.value)}
                          autoComplete="new-password"
                          maxLength={256}
                          required
                          className="h-11"
                        />
                      </div>
                      {passwordError ? (
                        <p
                          role="alert"
                          className="rounded-xl border border-destructive/35 bg-destructive/12 px-3.5 py-2.5 text-sm text-destructive sm:col-span-3"
                        >
                          {passwordError}
                        </p>
                      ) : null}
                      <div className="sm:col-span-3">
                        <Button
                          type="submit"
                          className="h-11 font-bold"
                          disabled={passwordMutation.isPending}
                        >
                          {passwordMutation.isPending ? (
                            <LoaderCircle className="animate-spin" />
                          ) : (
                            <LockKeyhole />
                          )}
                          Salvar nova senha
                        </Button>
                      </div>
                    </form>
                  </section>
                </div>
              )
            ) : null}

            {activeTab === "download" ? (
              <DownloadsPanel
                unlockedGameId={isAdmin ? "all" : accountGame.id}
                launchBusy={launchMutation.isPending}
                onLaunchR6={launchR6}
                copiedHash={copiedHash}
                onCopyHash={() => void copyHash()}
              />
            ) : null}

            {activeTab === "noticias" ? (
              <div className="space-y-5">
                <section className="glass-panel p-5 sm:p-6">
                  <div className="flex items-center gap-3">
                    <div className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                      <Newspaper className="size-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold">Notícias &amp; Atualizações</h2>
                      <p className="text-xs text-muted-foreground">
                        Acompanhe as novidades e mudanças do Crispy
                      </p>
                    </div>
                  </div>
                </section>
                {NEWS_ENTRIES.map((entry) => (
                  <article
                    key={entry.id}
                    className="glass-panel p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 sm:p-6"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="border-primary/30 bg-primary/10 text-[10px] font-bold uppercase tracking-wider text-primary">
                        {entry.tag}
                      </Badge>
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                        {formatNewsDate(entry.date)}
                      </span>
                    </div>
                    <h3 className="mt-3 text-xl font-bold tracking-[-0.02em]">{entry.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{entry.summary}</p>
                    <ul className="mt-4 space-y-2">
                      {entry.items.map((item) => (
                        <li
                          key={item}
                          className="flex gap-2.5 text-sm leading-6 text-foreground/85"
                        >
                          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            ) : null}

            {activeTab === "planos" && !isAdmin ? (
              <ClientPlansPanel canRedeem onGoToRedeem={() => setActiveTab("resgate")} />
            ) : null}

            {activeTab === "resgate" && !isAdmin ? (
              <div className="space-y-6">
                <section className="glass-panel p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                        <KeyRound className="size-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold">Resgatar key de renovação</h2>
                        <p className="text-xs text-muted-foreground">
                          Renove sua licença adicionando o tempo da key ao seu prazo
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 font-semibold"
                      onClick={() => setActiveTab("planos")}
                    >
                      <Crown /> Ver planos
                    </Button>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <InfoTile
                      icon={ShieldCheck}
                      label="Status"
                      value={account.isFrozen ? "Congelada — login bloqueado" : status.label}
                    />
                    <InfoTile
                      icon={CalendarDays}
                      label="Validade"
                      value={
                        account.expiresAt ? formatDate(account.expiresAt) : "Sem prazo (vitalícia)"
                      }
                    />
                    <InfoTile
                      icon={Clock3}
                      label="Tempo restante"
                      value={
                        account.isFrozen
                          ? "Pausado enquanto congelada"
                          : formatRemaining(account.expiresAt, account.serverNow)
                      }
                    />
                  </div>
                  <p className="mt-4 text-sm leading-6 text-muted-foreground">
                    Sua licença atual expira em{" "}
                    <strong className="text-foreground">
                      {account.expiresAt ? formatDate(account.expiresAt) : "sem prazo (vitalícia)"}
                    </strong>
                    {account.isFrozen ? " (congelada — prazo pausado)" : ""}. Ao resgatar uma key, a
                    duração configurada nela é somada ao seu prazo. Se a licença já estiver
                    expirada, a contagem começa a partir do momento do resgate.
                  </p>
                  <form
                    onSubmit={submitRedeem}
                    className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end"
                  >
                    <div className="flex-1 space-y-2">
                      <Label htmlFor="redeem-key">Key de renovação</Label>
                      <Input
                        id="redeem-key"
                        value={redeemKey}
                        onChange={(event) => setRedeemKey(event.target.value)}
                        placeholder={accountGame.keyExample}
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={64}
                        required
                        className="h-12 font-mono uppercase"
                      />
                    </div>
                    <Button
                      type="submit"
                      className="h-12 shrink-0 px-5 font-bold"
                      disabled={redeemMutation.isPending}
                    >
                      {redeemMutation.isPending ? (
                        <LoaderCircle className="animate-spin" />
                      ) : (
                        <KeyRound />
                      )}
                      Resgatar key {!redeemMutation.isPending ? <ArrowRight /> : null}
                    </Button>
                  </form>
                  {redeemError ? (
                    <p
                      role="alert"
                      className="mt-4 rounded-xl border border-destructive/35 bg-destructive/12 px-3.5 py-2.5 text-sm text-destructive"
                    >
                      {redeemError}
                    </p>
                  ) : null}
                  {lastRedeem ? (
                    <div className="mt-4 flex gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-foreground">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                      <div>
                        <div className="font-semibold">{lastRedeem.message}</div>
                        {lastRedeem.newExpiresAt ? (
                          <div className="mt-1 text-xs text-muted-foreground">
                            Nova validade: {formatDate(lastRedeem.newExpiresAt)}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </section>

                <section className="glass-panel-soft p-5 sm:p-6">
                  <h3 className="font-bold">Como funciona o resgate</h3>
                  <ul className="mt-3 space-y-2.5">
                    {[
                      "Cada key pode ser usada uma única vez e fica vinculada à sua conta.",
                      "Keys revogadas, expiradas ou já utilizadas são recusadas.",
                      "O tempo da key é somado à sua validade atual (ou contado a partir de agora, se a licença estiver expirada).",
                      "O congelamento continua funcionando normalmente depois do resgate: o prazo adicional também fica pausado enquanto a licença estiver congelada.",
                    ].map((rule) => (
                      <li
                        key={rule}
                        className="flex gap-2.5 text-sm leading-6 text-muted-foreground"
                      >
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                        {rule}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}

function QuickAction({
  icon: Icon,
  label,
  detail,
  accent = false,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  detail: string;
  accent?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "glass-panel-soft group flex cursor-pointer items-center gap-3 p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/45",
        accent ? "border-primary/35 bg-primary/10" : "",
      )}
    >
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl",
          accent ? "btn-premium" : "border border-primary/25 bg-primary/12 text-primary",
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-foreground">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{detail}</span>
      </span>
      <ArrowRight className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
    </button>
  );
}

function InfoTile({
  icon: Icon,
  label,
  value,
  mono = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="glass-tile p-4">
      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
        <Icon className="size-3.5 text-primary" /> {label}
      </div>
      <div
        className={cn(
          "mt-2 break-words text-sm font-semibold text-foreground",
          mono && "font-mono text-xs",
        )}
      >
        {value}
      </div>
    </div>
  );
}

function DownloadsPanel({
  unlockedGameId,
  launchBusy,
  onLaunchR6,
  copiedHash,
  onCopyHash,
}: {
  unlockedGameId: "cs2" | "r6" | "all";
  launchBusy: boolean;
  onLaunchR6: () => void;
  copiedHash: boolean;
  onCopyHash: () => void;
}) {
  const cs2Unlocked = unlockedGameId === "all" || unlockedGameId === "cs2";
  const r6Unlocked = unlockedGameId === "all" || unlockedGameId === "r6";
  const r6 = gameById("r6");

  return (
    <div className="space-y-6">
      <section className={cn("glass-panel overflow-hidden", !cs2Unlocked && "opacity-60")}>
        <div className="crispy-grid relative border-b border-white/10 p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-primary/15 blur-3xl" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
            <span className="block size-20 shrink-0 overflow-hidden rounded-[30%] shadow-[0_0_36px_oklch(0.66_0.2_258_/_0.35)] ring-1 ring-primary/35">
              <img
                src="/crispy-logo.png"
                alt="Crispy"
                width={80}
                height={80}
                className="size-full scale-[1.08] object-cover"
              />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                Counter-Strike 2
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                {CHEAT_DOWNLOAD.fileName}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Cheat externo Crispy para Windows 10/11 (64 bits), com ícone oficial do Crispy e
                login protegido por sessão assinada.
              </p>
            </div>
          </div>
          <div className="relative mt-6 flex flex-wrap gap-3">
            {cs2Unlocked ? (
              <Button asChild className="h-12 px-6 font-bold">
                <a href={CHEAT_DOWNLOAD.href} download={CHEAT_DOWNLOAD.fileName}>
                  <Download /> Baixar {CHEAT_DOWNLOAD.fileName}
                </a>
              </Button>
            ) : (
              <Button type="button" variant="outline" disabled className="h-12 px-6 font-semibold">
                <LockKeyhole /> Bloqueado — key CRISPY necessária
              </Button>
            )}
          </div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-6">
          <div className="glass-tile p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Versão
            </div>
            <div className="mt-1 font-mono text-lg font-bold">v{CHEAT_DOWNLOAD.version}</div>
          </div>
          <div className="glass-tile p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Tamanho
            </div>
            <div className="mt-1 font-mono text-lg font-bold">
              {CHEAT_DOWNLOAD.sizeBytes > 0
                ? formatBytes(CHEAT_DOWNLOAD.sizeBytes)
                : CHEAT_DOWNLOAD.sizeLabel}
            </div>
          </div>
          <div className="glass-tile p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Atualizado em
            </div>
            <div className="mt-1 font-mono text-lg font-bold">
              {formatDate(`${CHEAT_DOWNLOAD.updatedAt}T12:00:00`)}
            </div>
          </div>
        </div>
        <div className="border-t px-5 py-5 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              SHA-256 do arquivo
            </div>
            <Button variant="ghost" size="sm" className="h-8" onClick={onCopyHash}>
              {copiedHash ? <Check className="text-primary" /> : <Copy />} Copiar
            </Button>
          </div>
          <code className="mt-2 block break-all glass-inset px-3 py-2.5 font-mono text-[11px] leading-5 text-muted-foreground">
            {CHEAT_DOWNLOAD.sha256}
          </code>
        </div>
      </section>

      {cs2Unlocked ? (
        <section className="glass-panel p-5 sm:p-6">
          <h2 className="text-lg font-bold">Como usar</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Baixe o arquivo",
                text: "Clique em Baixar Crispy.exe e salve o executável em uma pasta local do seu computador.",
              },
              {
                step: "02",
                title: "Execute no Windows",
                text: "Abra o Crispy.exe. O ícone azul do C na janela de login confirma que é o executável oficial.",
              },
              {
                step: "03",
                title: "Entre com sua conta",
                text: "Use o mesmo usuário e senha deste site. O primeiro login válido vincula o computador à sua licença.",
              },
            ].map((item) => (
              <div key={item.step} className="glass-tile p-4">
                <div className="font-mono text-xs font-bold text-primary">{item.step}</div>
                <div className="mt-2 font-bold">{item.title}</div>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{item.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-3 glass-inset border-primary/30 p-4 text-sm leading-6 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              O executável verifica um selo de integridade ao iniciar e renova a sessão com o
              servidor a cada 60 segundos. Se a licença estiver congelada, expirada ou desativada, o
              login no Crispy.exe é recusado.
            </div>
          </div>
        </section>
      ) : null}

      <section className={cn("glass-panel overflow-hidden", !r6Unlocked && "opacity-60")}>
        <div
          className="relative border-b border-white/10 p-6 sm:p-8"
          style={{
            background:
              "radial-gradient(120% 130% at 0% 0%, rgba(255, 159, 67, 0.18), transparent 58%), linear-gradient(160deg, rgba(28, 16, 9, 0.6), rgba(8, 8, 12, 0.15))",
          }}
        >
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
            <span
              className="grid size-20 shrink-0 place-items-center rounded-[30%] border text-2xl font-black tracking-[-0.06em] text-[#ffd2a1]"
              style={{
                borderColor: "rgba(255, 159, 67, 0.4)",
                background:
                  "linear-gradient(135deg, rgba(255, 159, 67, 0.32), rgba(40, 20, 8, 0.6))",
                boxShadow: "0 0 36px rgba(255, 159, 67, 0.32)",
              }}
            >
              R6
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#ffb366]">
                {r6.kicker} · {r6.name}
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                {LAUNCHER_DOWNLOAD.fileName}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Painel do Crispy R6 para Windows 10/11 (64 bits): entre com a mesma conta do site e
                inicie o cheat por ele.
              </p>
            </div>
          </div>
          <div className="relative mt-6 flex flex-wrap gap-3">
            {r6Unlocked ? (
              <>
                <Button
                  type="button"
                  className="game-cta h-12 px-6 font-bold"
                  data-game="r6"
                  disabled={launchBusy}
                  onClick={onLaunchR6}
                >
                  {launchBusy ? <LoaderCircle className="animate-spin" /> : <Play />}
                  {launchBusy ? "Abrindo..." : "Iniciar R6"}
                </Button>
                <Button asChild variant="outline" className="h-12 font-semibold">
                  <a href={LAUNCHER_DOWNLOAD.href} download={LAUNCHER_DOWNLOAD.fileName}>
                    <Download /> Baixar {LAUNCHER_DOWNLOAD.fileName}
                  </a>
                </Button>
              </>
            ) : (
              <Button type="button" variant="outline" disabled className="h-12 px-6 font-semibold">
                <LockKeyhole /> Bloqueado — key R6 necessária
              </Button>
            )}
          </div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-3 sm:p-6">
          <div className="glass-tile p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Versão
            </div>
            <div className="mt-1 font-mono text-lg font-bold">v{LAUNCHER_DOWNLOAD.version}</div>
          </div>
          <div className="glass-tile p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Tamanho
            </div>
            <div className="mt-1 font-mono text-lg font-bold">{LAUNCHER_DOWNLOAD.sizeLabel}</div>
          </div>
          <div className="glass-tile p-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Atualizado em
            </div>
            <div className="mt-1 font-mono text-lg font-bold">
              {formatDate(`${LAUNCHER_DOWNLOAD.updatedAt}T12:00:00`)}
            </div>
          </div>
        </div>
      </section>

      {r6Unlocked ? (
        <section className="glass-panel p-5 sm:p-6">
          <h2 className="text-lg font-bold">Como usar</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Baixe o arquivo",
                text: `Clique em Baixar ${LAUNCHER_DOWNLOAD.fileName} e salve o executável em uma pasta local do seu computador.`,
              },
              {
                step: "02",
                title: "Entre no painel",
                text: `Abra o ${LAUNCHER_DOWNLOAD.fileName} e use o mesmo usuário e senha deste site.`,
              },
              {
                step: "03",
                title: "Inicie o R6",
                text: "Clique em Iniciar R6. O Windows pode pedir permissão de administrador na primeira vez.",
              },
            ].map((item) => (
              <div key={item.step} className="glass-tile p-4">
                <div className="font-mono text-xs font-bold text-[#ffb366]">{item.step}</div>
                <div className="mt-2 font-bold">{item.title}</div>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{item.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-3 glass-inset p-4 text-sm leading-6 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#ffb366]" />
            <div>
              O painel valida sua licença no servidor antes de abrir o R6. Se a licença estiver
              congelada, expirada ou desativada, o início é recusado.
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
