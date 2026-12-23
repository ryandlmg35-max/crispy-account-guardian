import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { CrispyLogo } from "@/components/crispy-logo";

export function ClientHeader({
  right,
  logoTo = "/",
}: {
  right?: ReactNode;
  logoTo?: "/" | "/conta";
}) {
  return (
    <header className="border-b border-white/8 bg-[#07162c]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link to={logoTo} aria-label="Crispy — página inicial" className="shrink-0">
          <CrispyLogo />
        </Link>
        {right ? <div className="flex items-center gap-2">{right}</div> : null}
      </div>
    </header>
  );
}

export function ClientFooter() {
  return (
    <p className="mt-8 text-center text-xs leading-5 text-muted-foreground">
      Crispy é 100% externo e somente leitura. Nenhum cheat é indetectável.
    </p>
  );
}

export function AuthShell({
  children,
  wide = false,
  back,
}: {
  children: ReactNode;
  wide?: boolean;
  back?: { href: string; label: string };
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#07162c]">
      <ClientHeader
        right={
          back ? (
            <a
              href={back.href}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> {back.label}
            </a>
          ) : null
        }
      />
      <main className="flex flex-1 items-start justify-center px-5 py-10 sm:items-center sm:py-14">
        <div className={wide ? "w-full max-w-2xl" : "w-full max-w-md"}>{children}</div>
      </main>
    </div>
  );
}
