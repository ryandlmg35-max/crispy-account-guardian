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
} from "lucide-react";
import { toast } from "sonner";

import { ClientPlansPanel } from "@/components/client-plans-panel";
import { ClientFooter, ClientHeader } from "@/components/client-chrome";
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
  requestAdminLauncherDownload,
  requestLauncherDownload,
  unfreezeAccount,
} from "@/lib/account.functions";
import type { AccountOverview, AccountStatus } from "@/lib/account-model";
import { clearClientToken, readClientToken, writeClientToken } from "@/lib/client-storage";
import { requestR6LaunchTicket } from "@/lib/games.functions";
import { LAUNCHER_DOWNLOAD, gameById, gameIdFromProduct } from "@/lib/games";
import { NEWS_ENTRIES, formatNewsDate } from "@/lib/news";
import { clearPendingPlan, readPendingPlan } from "@/lib/pending-plan";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/conta")({
  head: () => ({
    meta: [
      { title: "Minha conta | Crispy" },
      {
        name: "description",
        content:
          "Perfil, planos, download do CrispyLauncher.exe, notícias, resgate de key e congelamento da licença Crispy.",
      },
      { property: "og:title", content: "Minha conta | Crispy" },
      {
        property: "og:description",
        content:
          "Perfil, planos, download do CrispyLauncher.exe, notícias, resgate de key e congelamento da licença Crispy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AccountPage,
});

type TabKey = "jogos" | "licenca" | "planos" | "resgate" | "download" | "noticias" | "perfil";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "jogos", label: "Jogos" },
  { key: "licenca", label: "Licença" },
  { key: "planos", label: "Planos" },
  { key: "resgate", label: "Resgatar key" },
  { key: "download", label: "Download" },
  { key: "noticias", label: "Notícias" },
  { key: "perfil", label: "Conta" },
];

const ADMIN_TABS: TabKey[] = ["jogos", "planos", "download", "noticias", "perfil"];

function formatDate(value: string | null, includeTime = false): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    ...(includeTime ? { timeStyle: "short" } : {}),
  }).format(date);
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
      return {
        label: "Desativada",
        className: "border-white/12 bg-white/[0.05] text-muted-foreground",
      };
  }
}

function LoadingScreen({ label }: { label: string }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#07162c] px-6">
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
    <main className="grid min-h-screen place-items-center bg-[#07162c] px-6">
      <div className="cl-card w-full max-w-md p-8 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-xl bg-destructive/10 text-destructive">
          <AlertTriangle className="size-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold">Não foi possível carregar sua conta</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{message}</p>
        <Button className="mt-5 font-bold" onClick={onRetry}>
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
  const [pendingPlan] = useState(() => readPendingPlan());
  const [activeTab, setActiveTab] = useState<TabKey>(pendingPlan ? "planos" : "jogos");

  useEffect(() => {
    if (pendingPlan) clearPendingPlan();
  }, [pendingPlan]);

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
  const runLauncherDownload = useServerFn(requestLauncherDownload);
  const runAdminLauncherDownload = useServerFn(requestAdminLauncherDownload);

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
      if (result.token) {
        writeClientToken(result.token);
        setToken(result.token);
      }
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
      if (result.token) {
        writeClientToken(result.token);
        setToken(result.token);
      }
      toast.success(result.message);
      void queryClient.invalidateQueries({ queryKey: ["client-account"] });
    },
    onError: (error) =>
      setRedeemError(error instanceof Error ? error.message : "Não foi possível resgatar a key."),
  });

  const launcherDownloadMutation = useMutation({
    mutationFn: async () => {
      if (token) return runLauncherDownload({ data: { token } });
      if (adminEmail) return runAdminLauncherDownload({ data: {} });
      throw new Error("Sessão expirada. Entre novamente.");
    },
    onSuccess: (result) => {
      if (!result.ok) {
        if (result.sessionExpired) return expireSession(result.message);
        toast.error(result.message);
        return;
      }
      const anchor = document.createElement("a");
      anchor.href = result.url;
      anchor.download = LAUNCHER_DOWNLOAD.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      toast.success("Download autorizado. O link expira em 5 minutos.");
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Não foi possível autorizar o download.",
      ),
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
      toast.success("Abrindo o launcher...", {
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
      await navigator.clipboard.writeText(LAUNCHER_DOWNLOAD.sha256);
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
      hasKey: true,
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
  const keyless = !isAdmin && !account.allGames && !account.hasKey;
  const status = isAdmin
    ? { label: "Administrador", className: "border-primary/30 bg-primary/10 text-primary" }
    : keyless
      ? { label: "Sem key", className: "border-primary/30 bg-primary/10 text-primary" }
      : statusMeta(account.status);
  const freezeDots = isAdmin
    ? []
    : Array.from({ length: account.freezeLimit }, (_, index) => index < account.freezeCount);
  const visibleTabs = isAdmin ? TABS.filter((tab) => ADMIN_TABS.includes(tab.key)) : TABS;

  return (
    <div className="flex min-h-screen flex-col bg-[#07162c]">
      <ClientHeader
        right={
          <>
            <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-[#081b36] px-3 py-1.5 text-xs font-semibold sm:flex">
              <UserRound className="size-3.5 text-primary" />
              <span className="max-w-40 truncate">{account.username}</span>
            </div>
            <Button variant="outline" size="sm" onClick={logout} className="h-9">
              <LogOut /> Sair
            </Button>
          </>
        }
      />

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-7 sm:px-8 lg:py-9">
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
              Olá, {account.username}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isAdmin
                ? "Acesso administrativo ao Crispy."
                : "Gerencie sua licença, abra seus jogos e acompanhe as novidades."}
            </p>
          </div>
          <Badge className={cn("h-8 w-fit border px-3 text-xs font-bold", status.className)}>
            {status.label}
          </Badge>
        </section>

        {pendingLaunchUrl ? (
          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-warning/35 bg-warning/10 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-3">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
              <div>
                O navegador tentou abrir o <strong>{LAUNCHER_DOWNLOAD.fileName}</strong>. Se nada
                abriu, va até a aba <strong>Download</strong>, baixe o launcher e execute-o uma vez
                para registrar o protocolo.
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
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 font-semibold"
                onClick={() => {
                  setPendingLaunchUrl(null);
                  setActiveTab("download");
                }}
              >
                Ir para Download
              </Button>
            </div>
          </div>
        ) : null}

        <nav className="cl-tabs mt-6 flex gap-1.5 pb-0.5" aria-label="Seções da conta">
          {visibleTabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "shrink-0 cursor-pointer rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors",
                  active
                    ? "bg-primary/12 text-primary"
                    : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-6">
          {activeTab === "jogos" ? (
            <GameHub
              account={account}
              isAdmin={isAdmin}
              launchBusy={launchMutation.isPending}
              onLaunchR6={launchR6}
              onOpenDownloads={() => setActiveTab("download")}
              onOpenPlans={() => setActiveTab("planos")}
            />
          ) : null}

          {activeTab === "licenca" && !isAdmin ? (
            <div className="space-y-4">
              <section className="cl-card p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">Informações da licença</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Dados vinculados à sua conta Crispy
                    </p>
                  </div>
                  <Badge
                    className={cn("border px-2.5 py-0.5 text-[11px] font-bold", status.className)}
                  >
                    {status.label}
                  </Badge>
                </div>

                {keyless ? (
                  <div className="mt-4 flex gap-3 rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm text-foreground">
                    <KeyRound className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div>
                      Sua conta ainda não tem key. Vá até a aba{" "}
                      <button
                        type="button"
                        className="cursor-pointer font-semibold text-primary underline underline-offset-2"
                        onClick={() => setActiveTab("resgate")}
                      >
                        Resgatar key
                      </button>{" "}
                      e informe uma key grátis ou paga para liberar o download do launcher e os
                      jogos.
                    </div>
                  </div>
                ) : null}
                {account.status === "expired" ? (
                  <div className="mt-4 flex gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-foreground">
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
                  <div className="mt-4 flex flex-col gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between">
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
                  <div className="cl-tile mt-4 flex gap-3 text-sm text-muted-foreground">
                    <LockKeyhole className="mt-0.5 size-4 shrink-0" />
                    Sua conta está desativada. Entre em contato com o suporte para mais informações.
                  </div>
                ) : null}

                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <InfoTile icon={UserRound} label="Usuário" value={account.username} />
                  <InfoTile
                    icon={CalendarDays}
                    label="Validade"
                    value={
                      keyless
                        ? "Sem key ativa"
                        : account.expiresAt
                          ? formatDate(account.expiresAt)
                          : "Sem prazo (vitalícia)"
                    }
                  />
                  <InfoTile
                    icon={Clock3}
                    label="Tempo restante"
                    value={
                      keyless
                        ? "Resgate uma key para liberar"
                        : account.isFrozen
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

              <section className="cl-card p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">Congelar licença</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Pause o prazo da licença quando não estiver usando o Crispy
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {freezeDots.map((used, index) => (
                      <span
                        key={index}
                        className={cn(
                          "size-2.5 rounded-full",
                          used ? "bg-primary" : "border border-white/15 bg-white/[0.05]",
                        )}
                      />
                    ))}
                  </div>
                </div>
                <p className="mt-4 text-sm leading-6 text-muted-foreground">
                  Enquanto a licença estiver congelada, o tempo restante não é descontado e o login
                  no Crispy.exe fica bloqueado. Ao descongelar, todo o tempo que passou congelada é
                  devolvido ao seu prazo. Você pode fazer isso até{" "}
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
            </div>
          ) : null}

          {activeTab === "perfil" ? (
            <div className="space-y-4">
              {isAdmin ? (
                <section className="cl-card p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold">Conta administrativa</h2>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Acesso de administrador ao Crispy
                      </p>
                    </div>
                    <Badge className="border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                      Administrador
                    </Badge>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <InfoTile icon={UserRound} label="E-mail" value={account.username} />
                    <InfoTile icon={ShieldCheck} label="Permissão" value="Administrador" />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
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
                <section className="cl-card p-5 sm:p-6">
                  <h2 className="text-lg font-bold">Alterar senha</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    A mesma senha usada para entrar no site e no Crispy.exe
                  </p>
                  <form onSubmit={submitPassword} className="mt-4 grid gap-4 sm:grid-cols-3">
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
              )}
            </div>
          ) : null}

          {activeTab === "download" ? (
            <DownloadsPanel
              unlockedGameId={isAdmin || account.allGames ? "all" : accountGame.id}
              accountUnlocked={isAdmin || account.hasKey}
              launchBusy={launchMutation.isPending}
              downloadBusy={launcherDownloadMutation.isPending}
              onDownloadLauncher={() => launcherDownloadMutation.mutate()}
              onLaunchR6={launchR6}
              copiedHash={copiedHash}
              onCopyHash={() => void copyHash()}
            />
          ) : null}

          {activeTab === "noticias" ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <Newspaper className="size-5 text-primary" />
                <h2 className="text-xl font-extrabold tracking-[-0.03em]">
                  Notícias &amp; Atualizações
                </h2>
              </div>
              {NEWS_ENTRIES.map((entry) => (
                <article key={entry.id} className="cl-card p-5 sm:p-6">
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
                      <li key={item} className="flex gap-2.5 text-sm leading-6 text-foreground/85">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          ) : null}

          {activeTab === "planos" ? (
            <ClientPlansPanel
              canRedeem={!isAdmin}
              accountGameId={accountGame.id}
              initialGameId={pendingPlan?.game}
              initialPlanId={pendingPlan?.planId}
              onGoToRedeem={() => setActiveTab("resgate")}
            />
          ) : null}

          {activeTab === "resgate" && !isAdmin ? (
            <div className="space-y-4">
              <section className="cl-card p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">Resgatar key de renovação</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Renove sua licença adicionando o tempo da key ao seu prazo
                    </p>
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
                      keyless
                        ? "Sem key ativa"
                        : account.expiresAt
                          ? formatDate(account.expiresAt)
                          : "Sem prazo (vitalícia)"
                    }
                  />
                  <InfoTile
                    icon={Clock3}
                    label="Tempo restante"
                    value={
                      keyless
                        ? "Resgate uma key para liberar"
                        : account.isFrozen
                          ? "Pausado enquanto congelada"
                          : formatRemaining(account.expiresAt, account.serverNow)
                    }
                  />
                </div>
                <p className="mt-4 text-sm leading-6 text-muted-foreground">
                  {keyless ? (
                    <>
                      Sua conta ainda não tem key. Resgate uma key grátis ou paga abaixo para
                      liberar o launcher e os jogos. O tempo da key começa a contar agora.
                    </>
                  ) : (
                    <>
                      Sua licença atual expira em{" "}
                      <strong className="text-foreground">
                        {account.expiresAt ? formatDate(account.expiresAt) : "sem prazo (vitalícia)"}
                      </strong>
                      {account.isFrozen ? " (congelada — prazo pausado)" : ""}. Ao resgatar uma key,
                      a duração configurada nela é somada ao seu prazo. Se a licença já estiver
                      expirada, a contagem começa a partir do momento do resgate.
                    </>
                  )}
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

              <section className="cl-tile">
                <h3 className="font-bold">Como funciona o resgate</h3>
                <ul className="mt-3 space-y-2.5">
                  {[
                    "Cada key pode ser usada uma única vez e fica vinculada à sua conta.",
                    "Keys revogadas, expiradas ou já utilizadas são recusadas.",
                    "O tempo da key é somado à sua validade atual (ou contado a partir de agora, se a licença estiver expirada).",
                    "O congelamento continua funcionando normalmente depois do resgate: o prazo adicional também fica pausado enquanto a licença estiver congelada.",
                  ].map((rule) => (
                    <li key={rule} className="flex gap-2.5 text-sm leading-6 text-muted-foreground">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                      {rule}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          ) : null}
        </div>
        <ClientFooter />
      </main>
    </div>
  );
}

function InfoTile({
  icon: Icon,
  label,
  value,
  mono = false,
}: {
  icon: typeof UserRound;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="cl-tile">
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
  accountUnlocked,
  launchBusy,
  downloadBusy,
  onDownloadLauncher,
  onLaunchR6,
  copiedHash,
  onCopyHash,
}: {
  unlockedGameId: "cs2" | "r6" | "bloodstrike" | "valorant" | "all";
  accountUnlocked: boolean;
  launchBusy: boolean;
  downloadBusy: boolean;
  onDownloadLauncher: () => void;
  onLaunchR6: () => void;
  copiedHash: boolean;
  onCopyHash: () => void;
}) {
  const r6Unlocked = accountUnlocked && (unlockedGameId === "all" || unlockedGameId === "r6");

  return (
    <div className="space-y-4">
      <section className={cn("cl-card overflow-hidden", !accountUnlocked && "opacity-60")}>
        <div className="border-b border-white/8 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
              <Download className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                Launcher único
              </p>
              <h2 className="mt-1 text-xl font-extrabold tracking-[-0.03em]">
                {LAUNCHER_DOWNLOAD.fileName}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Um menu só para Counter-Strike 2, Rainbow Six Siege, BloodStrike e Valorant. Entre
                com a conta do site, o launcher confere no servidor se sua key está ativa para cada
                jogo, libera o jogo e mostra o botão Injetar com o tutorial de injeção. Os cheats de
                cada jogo são baixados pelo próprio launcher.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            {accountUnlocked ? (
              <Button
                type="button"
                className="h-11 px-5 font-bold"
                disabled={downloadBusy}
                onClick={onDownloadLauncher}
              >
                {downloadBusy ? <LoaderCircle className="animate-spin" /> : <Download />}
                Baixar {LAUNCHER_DOWNLOAD.fileName}
              </Button>
            ) : (
              <Button type="button" variant="outline" disabled className="h-11 px-5 font-semibold">
                <LockKeyhole /> Bloqueado — resgate uma key para liberar
              </Button>
            )}
            {r6Unlocked ? (
              <Button
                type="button"
                variant="outline"
                className="h-11 px-5 font-bold"
                disabled={launchBusy}
                onClick={onLaunchR6}
              >
                {launchBusy ? <LoaderCircle className="animate-spin" /> : <Play />}
                {launchBusy ? "Abrindo..." : "Iniciar R6"}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 p-5 sm:grid-cols-3 sm:p-6">
          <div className="cl-tile">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Versão
            </div>
            <div className="mt-1 font-mono text-base font-bold">v{LAUNCHER_DOWNLOAD.version}</div>
          </div>
          <div className="cl-tile">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Tamanho
            </div>
            <div className="mt-1 font-mono text-base font-bold">{LAUNCHER_DOWNLOAD.sizeLabel}</div>
          </div>
          <div className="cl-tile">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Atualizado em
            </div>
            <div className="mt-1 font-mono text-base font-bold">
              {formatDate(`${LAUNCHER_DOWNLOAD.updatedAt}T12:00:00`)}
            </div>
          </div>
        </div>

        <div className="border-t border-white/8 px-5 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              SHA-256 do arquivo
            </div>
            <Button variant="ghost" size="sm" className="h-8" onClick={onCopyHash}>
              {copiedHash ? <Check className="text-primary" /> : <Copy />} Copiar
            </Button>
          </div>
          <code className="mt-2 block break-all rounded-xl border border-white/8 bg-[#051022] px-3 py-2.5 font-mono text-[11px] leading-5 text-muted-foreground">
            {LAUNCHER_DOWNLOAD.sha256}
          </code>
        </div>
      </section>

      {accountUnlocked ? (
        <section className="cl-card p-5 sm:p-6">
          <h2 className="text-lg font-bold">Como usar</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {[
              {
                step: "01",
                title: "Baixe o launcher",
                text: `Clique em Baixar ${LAUNCHER_DOWNLOAD.fileName} e salve o executável em uma pasta local do seu computador.`,
              },
              {
                step: "02",
                title: "Entre com sua conta",
                text: "Abra o CRISPY e use o mesmo usuário e senha deste site. O launcher consulta sua conta e a key ativa de cada jogo.",
              },
              {
                step: "03",
                title: "Escolha o jogo e injete",
                text: "Jogos liberados abrem o botão Injetar e o tutorial. No CS2 você escolhe entre o Crispy externo (o launcher baixa o Crispy.exe e abre conectado ao jogo) e o Deadstar (o launcher baixa loader, injetor e DLL, configura hosts/certificado e sobe o servidor local); no R6 baixa o pacote e o bypass; no BloodStrike baixa e abre o BloodStrikePro como administrador, que injeta sozinho quando o jogo abre; no Valorant baixa o executável com a key preenchida e abre como administrador.",
              },
            ].map((item) => (
              <div key={item.step} className="cl-tile">
                <div className="font-mono text-xs font-bold text-primary">{item.step}</div>
                <div className="mt-2 font-bold">{item.title}</div>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{item.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex gap-3 rounded-xl border border-white/8 bg-[#051022] p-4 text-sm leading-6 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              O launcher valida sua licença no servidor antes de liberar cada jogo e confere o
              SHA-256 dos arquivos baixados. Se a licença estiver congelada, expirada ou desativada,
              o acesso é recusado.
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
