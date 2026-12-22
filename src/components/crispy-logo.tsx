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
      <span className="grid size-11 shrink-0 place-items-center">
        <span className="block size-full overflow-hidden rounded-full border border-primary/35">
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
