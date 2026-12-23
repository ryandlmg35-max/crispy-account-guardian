import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Menu, X } from "lucide-react";

import { CrispyLogo } from "@/components/crispy-logo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { readClientToken } from "@/lib/client-storage";
import { DISCORD_INVITE_URL } from "@/lib/community";

const HEADER_LINKS: { label: string; href: string; external?: boolean }[] = [
  { label: "Jogos", href: "/#jogos" },
  { label: "Como funciona", href: "/#como-funciona" },
  { label: "FAQ", href: "/#faq" },
  { label: "Discord", href: DISCORD_INVITE_URL, external: true },
];

async function hasAdminSession(): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return false;
    const { data: isAdmin, error: roleError } = await supabase.rpc("has_role", {
      _user_id: data.user.id,
      _role: "admin",
    });
    return !roleError && Boolean(isAdmin);
  } catch {
    return false;
  }
}

function useStoreSession(): boolean {
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const refreshSession = async () => {
      if (readClientToken()) {
        if (!cancelled) setHasSession(true);
        return;
      }
      const admin = await hasAdminSession();
      if (!cancelled) setHasSession(admin);
    };
    void refreshSession();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      void refreshSession();
    });
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  return hasSession;
}

export function StoreHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const hasSession = useStoreSession();

  return (
    <header className="st-header">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link to="/" aria-label="Crispy — página inicial" className="shrink-0">
          <CrispyLogo />
        </Link>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Navegação principal">
          {HEADER_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="st-header-link"
              {...(item.external ? { target: "_blank", rel: "noreferrer" } : {})}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 sm:flex">
          {hasSession ? (
            <Button asChild className="h-10 font-bold">
              <Link to="/conta">
                Minha conta <ArrowRight />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="h-10 font-semibold">
                <Link to="/entrar">Entrar</Link>
              </Button>
              <Button asChild className="h-10 font-bold">
                <Link to="/criar-conta">Criar conta</Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((value) => !value)}
          aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menuOpen}
          className="grid size-10 place-items-center rounded-lg border border-white/12 bg-white/[0.04] text-foreground sm:hidden"
        >
          {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {menuOpen ? (
        <div className="border-t border-white/8 bg-[#07162c] px-5 pb-5 pt-3 sm:hidden">
          <nav className="flex flex-col" aria-label="Navegação móvel">
            {HEADER_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-2 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-white/[0.05] hover:text-foreground"
                {...(item.external ? { target: "_blank", rel: "noreferrer" } : {})}
              >
                {item.label}
              </a>
            ))}
          </nav>
          {hasSession ? (
            <div className="mt-3">
              <Button asChild className="h-11 w-full font-bold">
                <Link to="/conta">Minha conta</Link>
              </Button>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button asChild variant="outline" className="h-11 font-semibold">
                <Link to="/entrar">Entrar</Link>
              </Button>
              <Button asChild className="h-11 font-bold">
                <Link to="/criar-conta">Criar conta</Link>
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </header>
  );
}

export function StoreFooter() {
  const hasSession = useStoreSession();

  return (
    <footer className="st-footer">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-sm">
            <Link to="/" aria-label="Crispy — página inicial" className="inline-block">
              <CrispyLogo />
            </Link>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Cheats para Counter-Strike 2, Rainbow Six Siege, BloodStrike e Valorant. Externos,
              somente leitura e com entrega automática via Pix.
            </p>
          </div>

          <div className="flex gap-12">
            <div>
              <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/60">
                Site
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <a href="/#jogos" className="st-footer-link">
                    Jogos
                  </a>
                </li>
                <li>
                  <a href="/#como-funciona" className="st-footer-link">
                    Como funciona
                  </a>
                </li>
                <li>
                  <a href="/#faq" className="st-footer-link">
                    FAQ
                  </a>
                </li>
                <li>
                  <a
                    href={DISCORD_INVITE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="st-footer-link"
                  >
                    Discord
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground/60">
                Conta
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                {hasSession ? (
                  <li>
                    <Link to="/conta" className="st-footer-link">
                      Minha conta
                    </Link>
                  </li>
                ) : (
                  <>
                    <li>
                      <Link to="/entrar" className="st-footer-link">
                        Entrar
                      </Link>
                    </li>
                    <li>
                      <Link to="/criar-conta" className="st-footer-link">
                        Criar conta
                      </Link>
                    </li>
                  </>
                )}
                <li>
                  <Link to="/conta" className="st-footer-link">
                    Área do cliente
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-white/8 pt-5 text-xs leading-5 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Crispy. Todos os direitos reservados.</p>
          <p className="sm:text-right">
            Nenhum cheat é 100% indetectável. O uso é por sua conta e risco.
          </p>
        </div>
      </div>
    </footer>
  );
}
