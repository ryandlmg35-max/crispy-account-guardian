import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Gift,
  KeyRound,
  LoaderCircle,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

import { CrispyLogo } from "@/components/crispy-logo";
import { TurnstileWidget } from "@/components/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDeviceFingerprint } from "@/lib/device-identity";
import { claimFreeLicenseKey } from "@/lib/free-keys.functions";
import { detectGameFromKeyInput, gameById, gameFromKeyCode, normalizeGameKey } from "@/lib/games";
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

type CreatedAccount = { username: string; expiresAt: string; game: "cs2" | "r6" };

const BENEFITS = [
  {
    icon: Gift,
    title: "1 dia grátis por PC",
    text: "Uma key gratuita por computador, sem cartão e sem assinatura.",
  },
  {
    icon: Zap,
    title: "Ativação na hora",
    text: "Cole a key, escolha seu usuário e o acesso é liberado imediatamente.",
  },
  {
    icon: ShieldCheck,
    title: "Cliente 100% externo",
    text: "Somente leitura, sem injeção e sem driver. Nenhum cheat é indetectável.",
  },
];

function formatExpiration(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(new Date(value));
}

function CreateAccountPage() {
  const [freeEmail, setFreeEmail] = useState("");
  const [freeKey, setFreeKey] = useState("");
  const [freeKeyError, setFreeKeyError] = useState("");
  const [copiedFreeKey, setCopiedFreeKey] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [licenseKey, setLicenseKey] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const detectedGame = detectGameFromKeyInput(licenseKey);
  const detectedDef = detectedGame ? gameById(detectedGame) : null;
  const r6Detected = detectedGame === "r6";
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
          turnstileToken,
        },
      });
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    onSuccess: (result) => {
      setLicenseKey(result.key);
      setFreeKey(result.key);
      setFreeKeyError("");
      setError("");
      setCopiedFreeKey(false);
      toast.success("Key grátis de 1 dia liberada!");
    },
    onSettled: () => {
      setTurnstileToken("");
      setTurnstileReset((value) => value + 1);
    },
    onError: (cause) => {
      setFreeKey("");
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
        game: gameFromKeyCode(normalizeGameKey(licenseKey)),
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
    if (!licenseKey.trim()) return setError("Informe a key de ativação.");
    if (!/^[A-Za-z0-9_.-]{2,32}$/.test(username.trim())) {
      return setError("Usuário inválido. Use letras, números, ponto, hífen ou sublinhado.");
    }
    if (password.length < 6) return setError("A senha deve ter pelo menos 6 caracteres.");
    if (password !== confirmPassword) return setError("As senhas não são iguais.");
    createAccount.mutate();
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-10 sm:py-14">
      <div className="pointer-events-none absolute left-1/2 top-[-8rem] h-96 w-[48rem] -translate-x-1/2 rounded-full bg-primary/14 blur-3xl" />

      <div className="relative w-full max-w-6xl">
        <div className="mb-6 flex justify-center lg:hidden">
          <Link to="/" aria-label="Voltar ao início">
            <CrispyLogo />
          </Link>
        </div>

        <div className="glass-panel overflow-hidden">
          <div className="grid lg:grid-cols-[0.86fr_1.14fr]">
            <section className="relative hidden overflow-hidden p-10 lg:flex lg:flex-col lg:justify-between">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_0%_0%,oklch(0.55_0.2_255_/_0.28),transparent_58%),radial-gradient(100%_80%_at_100%_100%,oklch(0.5_0.2_285_/_0.22),transparent_60%)]" />
              <div className="crispy-grid pointer-events-none absolute inset-0 opacity-50" />

              <div className="relative">
                <Link to="/" aria-label="Voltar ao início" className="inline-block">
                  <CrispyLogo />
                </Link>
              </div>

              <div className="relative py-10">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-primary backdrop-blur-md">
                  <span className="size-1.5 rounded-full bg-primary shadow-[0_0_10px_2px_oklch(0.67_0.2_255_/_0.8)]" />
                  Novo acesso
                </div>
                <h2 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em]">
                  <span className="text-shine">Teste grátis</span>
                  <br />
                  por 1 dia inteiro.
                </h2>
                <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">
                  Pegue sua key gratuita, crie sua conta e conheça o Crispy na prática antes de
                  escolher um plano.
                </p>

                <ul className="mt-8 space-y-4">
                  {BENEFITS.map((item) => (
                    <li key={item.title} className="flex gap-3.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary">
                        <item.icon className="size-4" />
                      </span>
                      <div>
                        <div className="text-sm font-semibold text-foreground">{item.title}</div>
                        <div className="mt-0.5 text-xs leading-5 text-muted-foreground">
                          {item.text}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative flex items-center gap-2 text-[11px] text-muted-foreground">
                <KeyRound className="size-3.5 text-primary" />
                Depois do teste, continue com key paga via Pix
              </div>
            </section>

            <section className="relative p-6 sm:p-9 lg:p-10">
              <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-px bg-gradient-to-b from-transparent via-white/12 to-transparent lg:block" />

              {created ? (
                <div className="py-6 text-center">
                  <div className="mx-auto grid size-16 place-items-center rounded-2xl border border-success/35 bg-success/15 text-success shadow-[0_0_40px_-8px_oklch(0.74_0.15_205_/_0.55)]">
                    <CheckCircle2 className="size-8" />
                  </div>
                  <h1 className="mt-6 text-3xl font-extrabold tracking-[-0.03em]">
                    <span className="text-shine">Conta criada</span>
                  </h1>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                    Entre no painel com o usuário{" "}
                    <strong className="text-foreground">{created.username}</strong> e sua senha.
                  </p>
                  <div className="mt-4 flex justify-center">
                    {(() => {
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
                    })()}
                  </div>
                  <div className="glass-inset mt-6 p-4 text-left">
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                      Válida até
                    </div>
                    <div className="mt-1 text-sm font-bold">
                      {formatExpiration(created.expiresAt)}
                    </div>
                  </div>
                  <Button asChild size="lg" className="mt-7 h-12 w-full font-bold">
                    <Link to="/entrar">
                      Ir para o login <ArrowRight />
                    </Link>
                  </Button>
                </div>
              ) : (
                <>
                  <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-primary">
                    Primeiro acesso
                  </div>
                  <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">
                    <span className="text-shine">Criar conta</span>
                  </h1>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    Ative sua key para criar seu acesso em menos de um minuto.
                  </p>

                  {r6Detected ? (
                    <div
                      className="mt-6 flex gap-3 rounded-2xl border p-4 text-sm"
                      style={{
                        borderColor: "rgba(255, 159, 67, 0.4)",
                        background: "rgba(255, 159, 67, 0.1)",
                      }}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#ff9f43]/20 font-mono text-xs font-black text-[#ffb366]">
                        R6
                      </span>
                      <div>
                        <div className="font-bold text-foreground">Key R6 detectada</div>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          Esta key cria uma conta do Rainbow Six Siege com aimbot + macro. O teste
                          grátis de 1 dia vale apenas para o CS2.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="glass-panel-soft mt-6 border-primary/30 p-4 sm:p-5">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-8 place-items-center rounded-lg bg-primary/15 text-primary">
                          <Gift className="size-4" />
                        </span>
                        <div className="text-sm font-bold text-foreground">Key grátis de 1 dia</div>
                        <span className="ml-auto rounded-full border border-primary/30 bg-primary/12 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-primary">
                          Grátis
                        </span>
                      </div>
                      <p className="mt-2.5 text-xs leading-5 text-muted-foreground">
                        Informe um e-mail que ainda não resgatou a key gratuita. Cada e-mail e cada
                        PC liberam uma única key de 1 dia; depois, só com key paga.
                      </p>
                      <form
                        onSubmit={claimFreeKeySubmit}
                        className="mt-3.5 flex flex-col gap-2 sm:flex-row"
                      >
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
                          {freeKeyClaim.isPending ? (
                            <LoaderCircle className="animate-spin" />
                          ) : (
                            <Gift />
                          )}
                          Pegar key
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
                        <div className="mt-3.5 rounded-xl border border-success/35 bg-success/10 p-3.5">
                          <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-success">
                            Sua key gratuita de 1 dia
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
                            A key já foi preenchida abaixo. Ela libera 1 dia de acesso depois de
                            criar a conta.
                          </p>
                        </div>
                      ) : null}
                    </div>
                  )}

                  <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2 sm:col-span-2">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="activation-key">Key de ativação</Label>
                        {detectedDef ? (
                          <span
                            className="rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em]"
                            style={{
                              borderColor: `${detectedDef.accent}55`,
                              backgroundColor: detectedDef.accentSoft,
                              color: detectedDef.accent,
                            }}
                          >
                            {detectedDef.id === "r6" ? "R6 detectada" : "CS2 detectada"}
                          </span>
                        ) : null}
                      </div>
                      <Input
                        id="activation-key"
                        value={licenseKey}
                        onChange={(event) => setLicenseKey(event.target.value)}
                        placeholder={r6Detected ? "R6-XXXX-XXXX-XXXX" : "CRISPY-XXXX-XXXX-XXXX"}
                        autoComplete="off"
                        spellCheck={false}
                        required
                        className="h-12 font-mono uppercase tracking-[0.06em]"
                      />
                      {detectedDef ? (
                        <p className="text-xs text-muted-foreground">
                          {detectedDef.id === "r6"
                            ? "Sua conta será criada para Rainbow Six Siege (aimbot + macro)."
                            : "Sua conta será criada para Counter-Strike 2 (Crispy.exe externo)."}
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label htmlFor="create-username">Usuário</Label>
                      <Input
                        id="create-username"
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        placeholder="Seu nome de usuário"
                        maxLength={32}
                        autoComplete="username"
                        required
                        className="h-12"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="create-password">Senha</Label>
                      <Input
                        id="create-password"
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Mínimo de 6 caracteres"
                        maxLength={256}
                        autoComplete="new-password"
                        required
                        className="h-12"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="create-password-confirm">Confirmar senha</Label>
                      <Input
                        id="create-password-confirm"
                        type="password"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        placeholder="Repita a senha"
                        maxLength={256}
                        autoComplete="new-password"
                        required
                        className="h-12"
                      />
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

                  <p className="mt-6 text-center text-sm text-muted-foreground">
                    Já tem conta?{" "}
                    <Link
                      to="/entrar"
                      className="font-semibold text-primary underline decoration-primary/70 decoration-2 underline-offset-4 transition-colors hover:text-primary/80"
                    >
                      Entrar
                    </Link>
                  </p>
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
