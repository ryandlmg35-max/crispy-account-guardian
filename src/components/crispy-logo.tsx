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
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary shadow-[0_8px_30px_oklch(0.87_0.2_125_/_0.16)]">
        <svg viewBox="0 0 32 32" className="size-6" aria-hidden="true">
          <path
            d="M23.7 9.2a10 10 0 1 0 0 13.6"
            fill="none"
            stroke="oklch(0.21 0.035 165)"
            strokeWidth="5"
            strokeLinecap="square"
          />
          <path d="M18 13h8v6h-8z" fill="oklch(0.21 0.035 165)" />
        </svg>
      </div>
      <div className="leading-none">
        <div
          className={cn(
            "text-xl font-extrabold tracking-[-0.04em]",
            inverse ? "text-sidebar-foreground" : "text-foreground",
          )}
        >
          crispy<span className="text-primary">.</span>
        </div>
        <div
          className={cn(
            "mt-1 font-mono text-[9px] uppercase tracking-[0.24em]",
            inverse ? "text-sidebar-foreground/45" : "text-muted-foreground",
          )}
        >
          license control
        </div>
      </div>
    </div>
  );
}
