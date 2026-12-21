import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "btn-premium",
        destructive:
          "border border-destructive/50 bg-destructive/90 text-destructive-foreground shadow-[0_10px_26px_-10px_oklch(0.64_0.22_22_/_0.7)] hover:bg-destructive",
        outline:
          "border border-white/12 bg-white/[0.04] text-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0_/_0.06)] backdrop-blur-md hover:border-primary/45 hover:bg-primary/12 hover:text-foreground",
        secondary:
          "border border-white/10 bg-white/[0.07] text-secondary-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0_/_0.06)] backdrop-blur-md hover:border-primary/35 hover:bg-white/[0.11]",
        ghost: "text-muted-foreground hover:bg-white/[0.06] hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        xs: "h-6 gap-1 rounded-lg px-2 text-xs [&_svg]:size-3",
        sm: "h-8 rounded-lg px-3 text-xs",
        lg: "h-11 px-7 text-[0.95rem]",
        icon: "size-10",
        "icon-xs": "size-6 [&_svg]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
