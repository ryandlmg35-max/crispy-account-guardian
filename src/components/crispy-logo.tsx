import { cn } from "@/lib/utils";

export function CrispyLogo({
  className,
  inverse = false,
}: {
  className?: string;
  inverse?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="relative grid size-11 shrink-0 place-items-center">
        <span className="pointer-events-none absolute -inset-1.5 rounded-full bg-primary/35 blur-xl" />
        <span className="relative block size-full overflow-hidden rounded-[30%] ring-1 ring-primary/35 shadow-[0_8px_28px_-6px_oklch(0.6_0.2_255_/_0.65)]">
          <img
            src="/crispy-logo.png"
            alt="Logo Crispy"
            width={44}
            height={44}
            draggable={false}
            className="size-full scale-[1.08] object-cover"
          />
        </span>
      </span>
      <div className="leading-none">
        <div
          className={cn(
            "text-xl font-extrabold tracking-[-0.04em]",
            inverse ? "text-sidebar-foreground" : "text-foreground",
          )}
        >
          Crispy<span className="text-primary">.</span>
        </div>
        <div
          className={cn(
            "mt-1 font-mono text-[9px] uppercase tracking-[0.24em]",
            inverse ? "text-sidebar-foreground/50" : "text-muted-foreground",
          )}
        >
          account guardian
        </div>
      </div>
    </div>
  );
}
