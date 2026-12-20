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
      <img
        src="/crispy-logo.png"
        alt="Logo Crispy"
        width={40}
        height={40}
        className="size-10 shrink-0 rounded-xl shadow-[0_0_24px_oklch(0.66_0.2_258_/_0.35)]"
      />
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
