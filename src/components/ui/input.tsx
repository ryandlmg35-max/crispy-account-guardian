import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full rounded-xl border border-white/10 bg-[oklch(0.075_0.02_264_/_0.62)] px-3.5 py-1 text-base text-foreground shadow-[inset_0_2px_10px_oklch(0.02_0.02_264_/_0.35)] transition-[border-color,box-shadow,background-color] duration-200 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground/65 hover:border-white/18 focus-visible:border-primary/60 focus-visible:bg-[oklch(0.09_0.022_264_/_0.72)] focus-visible:outline-hidden focus-visible:ring-4 focus-visible:ring-primary/18 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
