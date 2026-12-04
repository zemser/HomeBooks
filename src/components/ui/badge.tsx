import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/cn";

export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-medium",
  {
    variants: {
      tone: {
        neutral: "border-default bg-subtle text-muted",
        brand: "border-accent-primary/20 bg-accent-soft text-accent-text",
        positive:
          "border-status-positive-border bg-status-positive-bg text-status-positive",
        warning:
          "border-status-warning-border bg-status-warning-bg text-status-warning",
        negative:
          "border-status-negative-border bg-status-negative-bg text-status-negative",
      },
      size: {
        sm: "px-2 py-0.5 text-[11px] leading-4",
        md: "px-2.5 py-0.5 text-xs leading-5",
      },
    },
    defaultVariants: {
      tone: "neutral",
      size: "md",
    },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
  icon?: React.ReactNode;
  ref?: React.Ref<HTMLSpanElement>;
}

export function Badge({
  tone,
  size,
  dot = false,
  icon,
  className,
  children,
  ref,
  ...props
}: BadgeProps) {
  return (
    <span
      ref={ref}
      className={cn(badgeVariants({ tone, size }), className)}
      {...props}
    >
      {dot ? (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-current"
          aria-hidden="true"
        />
      ) : null}
      {icon ? (
        <span
          className="inline-flex shrink-0 items-center [&>svg]:h-3 [&>svg]:w-3"
          aria-hidden="true"
        >
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
}
