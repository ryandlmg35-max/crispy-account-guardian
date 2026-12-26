import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  LoaderCircle,
} from "lucide-react";
import { toast } from "sonner";

import { AuthShell, ClientFooter } from "@/components/client-chrome";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDeviceFingerprint } from "@/lib/device-identity";
import { claimFreeLicenseKey } from "@/lib/free-keys.functions";
import { detectGameFromKeyInput, gameById, type GameId } from "@/lib/games";
import { registerWithLicenseKey } from "@/lib/registration.functions";

export const Route = createFileRoute("/criar-conta")({
  head: () => ({
    meta: [
      { title: "Criar conta | Crispy" },
      {
        name: "description",
        content: "Ative sua key de licença e crie seu usuário e senha para acessar o Crispy.",
      },
      { property: "og:title", content: "Criar conta | Crispy" },
      {
        property: "og:description",
        content: "Ative sua key de licença e crie seu usuário e senha para acessar o Crispy.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CreateAccountPage,
});

type CreatedAccount = {
  username: string;
  expiresAt: string | null;
  game: GameId | null;
};

function formatExpiration(value: string | null): string {
  if (!value) return "Vitalícia — não expira";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(date);
}

function CreateAccountPage() {
  const [freeEmail, setFreeEmail] = useState("");
  const [freeGame, setFreeGame] = useState<GameId>("cs2");
  const [freeKey, setFreeKey] = useState("");
  const [freeKeyInfo, setFreeKeyInfo] = useState<{ game: GameId; durationLabel: string } | null>(
    null,
  );
  const [freeKeyError, setFreeKeyError] = useState("");
  const [copiedFreeKey, setCopiedFreeKey] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [licenseKey, setLicenseKey] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const detectedGame = detectGameFromKeyInput(licenseKey);
  const detectedDef = detectedGame ? gameById(detectedGame) : null;
  const freeGameDef = gameById(freeGame);
  const freeDurationFor = (game: GameId) => (game === "cs2" ? "1 dia grátis" : "3 horas grátis");
  const turnstileSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();
  const register = useServerFn(registerWithLicenseKey);
  const claimFreeKey = useServerFn(claimFreeLicenseKey);

  useEffect(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("key")?.trim();
      if (!fromUrl) return;
      const normalized = fromUrl.slice(0, 64).toUpperCase();
      setLicenseKey((current) => (current ? current : normalized));
    } catch {
      // Sem acesso à URL atual; o campo continua vazio para preenchimento manual.
    }
  }, []);

  const freeKeyClaim = useMutation({
    mutationFn: async () => {
      const email = freeEmail.trim();
      if (!email) throw new Error("Informe seu e-mail.");
      if (turnstileSiteKey && !turnstileToken) {
        throw new Error("Complete a verificação antiabuso antes de pegar a key.");
      }
      const result = await claimFreeKey({
        data: {
          email,
          deviceFingerprint: getDeviceFingerprint(),
          game: freeGame,
          turnstileToken,
        },
      });
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    onSuccess: (result) => {
      setLicenseKey(result.key);
      setFreeKey(result.key);
      setFreeKeyInfo({ game: result.game, durationLabel: result.durationLabel });
      setFreeKeyError("");
      setError("");
      setCopiedFreeKey(false);
      toast.success(`Key grátis de ${result.durationLabel} liberada!`);
    },
    onSettled: () => {
      setTurnstileToken("");
      setTurnstileReset((value) => value + 1);
    },
    onError: (cause) => {
      setFreeKey("");
      setFreeKeyInfo(null);
      setFreeKeyError(
        cause instanceof Error ? cause.message : "Não foi possível liberar a key grátis.",
      );
    },
  });

  const createAccount = useMutation({
    mutationFn: async () => {
      const result = await register({
        data: { key: licenseKey.trim(), username: username.trim(), password },
      });
      if (!result.ok) throw new Error(result.message);
      return {
        username: result.username,
        expiresAt: result.expiresAt,
        game: result.game,
      };
    },
    onSuccess: (result) => {
      setCreated(result);
      setPassword("");
      setConfirmPassword("");
    },
    onError: (cause) => setError(cause.message),
  });

  const claimFreeKeySubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setFreeKeyError("");
    if (!freeEmail.trim()) return setFreeKeyError("Informe seu e-mail.");
    freeKeyClaim.mutate();
  };

  const copyFreeKey = async () => {
    if (!freeKey) return;
    try {
      await navigator.clipboard.writeText(freeKey);
      setCopiedFreeKey(true);
      toast.success("Key copiada.");
    } catch {
      toast.error("Não foi possível copiar a key.");
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!/^[A-Za-z0-9_.@+-]{2,64}$/.test(username.trim())) {
      return setError(
        "Usuário inválido. Use letras, números, ponto, hífen, sublinhado, @ ou + (pode ser seu e-mail).",
      );
    }
    if (password.length < 6) return setError("A senha deve ter pelo menos 6 caracteres.");
    if (password !== confirmPassword) return setError("As senhas não são iguais.");
    createAccount.mutate();
  };

  return (
    <AuthShell wide>
      {created ? (
        <section className="cl-card p-6 text-center sm:p-8">
          <div className="mx-auto grid size-14 place-items-center rounded-full border border-success/35 bg-success/12 text-success">
            <CheckCircle2 className="size-7" />
          </div>
          <h1 className="mt-5 text-2xl font-extrabold tracking-[-0.03em]">Conta criada</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
            Entre no painel com o usuário{" "}
            <strong className="text-foreground">{created.username}</strong> e sua senha.
          </p>
          <div className="mt-4 flex justify-center">
            {created.game ? (
              (() => {
                const game = gameById(created.game);
                return (
                  <span
                    className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold"
                    style={{
                      borderColor: `${game.accent}55`,
                      backgroundColor: game.accentSoft,
                      color: game.accent,
                    }}
                  >
                    Jogo liberado: {game.name}
                  </span>
                );
              })()
            ) : (
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                <KeyRound className="size-3.5" /> Conta sem key — resgate uma key para liberar o
                launcher
              </span>
            )}
          </div>
          <div className="cl-tile mt-6 text-left">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              Validade
            </div>
            <div className="mt-1 text-sm font-bold">
              {created.game
                ? formatExpiration(created.expiresAt)
                : "Sem key ativa — resgate uma key grátis ou paga no painel"}
            </div>
          </div>
          <Button asChild size="lg" className="mt-6 h-12 w-full font-bold">
            <Link to="/entrar">
              Ir para o login <ArrowRight />
            </Link>
          </Button>
        </section>
      ) : (
        <section className="cl-card p-6 sm:p-8">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
            Primeiro acesso
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
            Criar conta
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
            Crie sua conta com ou sem key. Com uma key o jogo libera na hora; sem key você entra
            no painel e resgata uma key grátis ou paga para liberar o launcher.
          </p>

          <div className="cl-tile mt-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-lg bg-primary/15 text-primary">
                <Gift className="size-4" />
              </span>
              <div className="text-sm font-bold text-foreground">Teste grátis — escolha o jogo</div>
              <span className="ml-auto rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-primary">
                Grátis
              </span>
            </div>
            <p className="mt-2.5 text-xs leading-5 text-muted-foreground">
              Escolha o jogo e informe um e-mail que ainda não resgatou a key gratuita. Cada e-mail
              e cada PC liberam uma única key grátis:{" "}
              <strong className="text-foreground">1 dia no CS2</strong> e{" "}
              <strong className="text-foreground">
                3 horas no R6, no BloodStrike e no Valorant
              </strong>
              .
            </p>

            <div className="mt-3 grid gap-2 sm:grid-cols-4">
              {[
                gameById("cs2"),
                gameById("r6"),
                gameById("bloodstrike"),
                gameById("valorant"),
              ].map((option) => {
                const selected = freeGame === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setFreeGame(option.id)}
                    aria-pressed={selected}
                    disabled={freeKeyClaim.isPending}
                    className="flex cursor-pointer flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60"
                    style={
                      selected
                        ? {
                            borderColor: `${option.accent}88`,
                            backgroundColor: option.accentSoft,
                          }
                        : {
                            borderColor: "rgba(255,255,255,0.1)",
                            backgroundColor: "rgba(255,255,255,0.03)",
                          }
                    }
                  >
                    <span className="text-xs font-bold text-foreground">{option.name}</span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                      {freeDurationFor(option.id)}
                    </span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={claimFreeKeySubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input
                id="free-key-email"
                type="email"
                aria-label="E-mail para key grátis"
                value={freeEmail}
                onChange={(event) => setFreeEmail(event.target.value)}
                placeholder="seu@email.com"
                autoComplete="email"
                maxLength={254}
                disabled={freeKeyClaim.isPending}
                className="h-11"
              />
              <Button
                type="submit"
                variant="secondary"
                disabled={freeKeyClaim.isPending}
                className="h-11 shrink-0 font-bold"
              >
                {freeKeyClaim.isPending ? <LoaderCircle className="animate-spin" /> : <Gift />}
                Pegar key de {freeGameDef.name}
              </Button>
            </form>
            {turnstileSiteKey ? (
              <div className="mt-3">
                <TurnstileWidget
                  siteKey={turnstileSiteKey}
                  resetKey={turnstileReset}
                  onToken={(token) => setTurnstileToken(token ?? "")}
                />
              </div>
            ) : null}
            {freeKeyError ? (
              <p
                role="alert"
                className="mt-2.5 rounded-xl border border-destructive/35 bg-destructive/12 px-3 py-2 text-xs text-destructive"
              >
                {freeKeyError}
              </p>
            ) : null}
            {freeKey ? (
              <div className="mt-3 rounded-xl border border-success/35 bg-success/10 p-3.5">
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-success">
                  Sua key grátis de{" "}
                  {freeKeyInfo ? gameById(freeKeyInfo.game).name : freeGameDef.name} —{" "}
                  {freeKeyInfo?.durationLabel ?? freeDurationFor(freeGame).replace(" grátis", "")}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <code className="min-w-0 flex-1 break-all font-mono text-sm font-bold text-foreground">
                    {freeKey}
                  </code>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void copyFreeKey()}
                    className="shrink-0"
                  >
                    {copiedFreeKey ? <CheckCircle2 /> : <Copy />}
                    {copiedFreeKey ? "Copiada" : "Copiar"}
                  </Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  A key já foi preenchida abaixo. Ela libera{" "}
                  {freeKeyInfo?.durationLabel ?? "o tempo de teste"} de acesso depois de criar a
                  conta.
                </p>
              </div>
            ) : null}
          </div>

          <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="activation-key">Key de ativação (opcional)</Label>
                {detectedDef ? (
                  <span
                    className="rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
                    style={{
                      borderColor: `${detectedDef.accent}55`,
                      backgroundColor: detectedDef.accentSoft,
                      color: detectedDef.accent,
                    }}
                  >
                    {detectedDef.id === "r6"
                      ? "R6 detectada"
                      : detectedDef.id === "bloodstrike"
                        ? "BloodStrike detectada"
                        : detectedDef.id === "valorant"
                          ? "Valorant detectada"
                          : "CS2 detectada"}
                  </span>
                ) : null}
              </div>
              <Input
                id="activation-key"
                value={licenseKey}
                onChange={(event) => setLicenseKey(event.target.value)}
                placeholder={
                  detectedDef ? detectedDef.keyExample : "Opcional — deixe vazio para criar sem key"
                }
                autoComplete="off"
                spellCheck={false}
                className="h-12 font-mono uppercase tracking-[0.06em]"
              />
              {detectedDef ? (
                <p className="text-xs text-muted-foreground">
                  {detectedDef.id === "r6"
                    ? "Sua conta será criada para Rainbow Six Siege (aimbot + macro)."
                    : detectedDef.id === "bloodstrike"
                      ? "Sua conta será criada para BloodStrike (aimbot + ESP)."
                      : detectedDef.id === "valorant"
                        ? "Sua conta será criada para Valorant (aimbot + visual)."
                        : "Sua conta será criada para Counter-Strike 2 (Crispy externo ou Deadstar)."}
                </p>
              ) : null}
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="create-username">Usuário ou e-mail</Label>
              <Input
                id="create-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Seu usuário ou e-mail"
                maxLength={64}
                autoComplete="username"
                required
                className="h-12"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-password">Senha</Label>
              <div className="relative">
                <Input
                  id="create-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Mínimo de 6 caracteres"
                  maxLength={256}
                  autoComplete="new-password"
                  required
                  className="h-12 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-password-confirm">Confirmar senha</Label>
              <div className="relative">
                <Input
                  id="create-password-confirm"
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Repita a senha"
                  maxLength={256}
                  autoComplete="new-password"
                  required
                  className="h-12 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            {error ? (
              <p
                role="alert"
                className="rounded-xl border border-destructive/35 bg-destructive/12 px-3.5 py-2.5 text-sm text-destructive sm:col-span-2"
              >
                {error}
              </p>
            ) : null}
            <Button
              type="submit"
              disabled={createAccount.isPending}
              className="h-12 w-full font-bold sm:col-span-2"
            >
              {createAccount.isPending ? <LoaderCircle className="animate-spin" /> : null}
              Criar conta {!createAccount.isPending ? <ArrowRight /> : null}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Já tem conta?{" "}
            <Link
              to="/entrar"
              className="font-semibold text-primary underline decoration-primary/50 underline-offset-4 transition-colors hover:text-primary/80"
            >
              Entrar
            </Link>
          </p>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
            <KeyRound className="size-3.5 text-primary" /> Depois do teste, continue com key paga
            via Pix
          </p>
        </section>
      )}
      <ClientFooter />
    </AuthShell>
  );
}
