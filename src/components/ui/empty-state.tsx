import type * as React from "react";

import { cn } from "@/lib/cn";

import { Card } from "./card";

export interface EmptyStateProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  icon?: React.ReactNode;
  title: React.ReactNode;
  headingLevel?: "h2" | "h3";
  description?: React.ReactNode;
  actions?: React.ReactNode;
  variant?: "card" | "plain";
}

export function EmptyState({
  icon,
  title,
  headingLevel = "h2",
  description,
  actions,
  variant = "card",
  className,
  ...props
}: EmptyStateProps) {
  const Heading = headingLevel;
  const inner = (
    <>
      {icon ? (
        <div
          className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-subtle text-muted [&>svg]:h-5 [&>svg]:w-5"
          aria-hidden="true"
        >
          {icon}
        </div>
      ) : null}
      <Heading className="text-base font-semibold text-primary">{title}</Heading>
      {description ? (
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
          {description}
        </p>
      ) : null}
      {actions ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {actions}
        </div>
      ) : null}
    </>
  );

  const layoutClass =
    "flex flex-col items-center justify-center px-6 py-10 text-center";

  if (variant === "plain") {
    return (
      <div className={cn(layoutClass, className)} {...props}>
        {inner}
      </div>
    );
  }

  return (
    <Card
      as="div"
      variant="default"
      padding="none"
      className={cn(layoutClass, className)}
      {...props}
    >
      {inner}
    </Card>
  );
}
