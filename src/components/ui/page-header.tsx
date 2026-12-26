import type * as React from "react";

import { cn } from "@/lib/cn";

export interface PageHeaderProps
  extends Omit<React.HTMLAttributes<HTMLElement>, "title"> {
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  tabs?: React.ReactNode;
  testId?: string;
}

export function PageHeader({
  title,
  eyebrow,
  description,
  actions,
  tabs,
  testId,
  className,
  ...props
}: PageHeaderProps) {
  return (
    <header
      data-testid={testId}
      className={cn("flex flex-col gap-4", className)}
      {...props}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          {eyebrow ? (
            <div className="text-xs font-medium uppercase tracking-[0.06em] text-caption">
              {eyebrow}
            </div>
          ) : null}
          <h1
            tabIndex={-1}
            className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-primary outline-none sm:text-[1.75rem]"
          >
            {title}
          </h1>
          {description ? (
            <p className="max-w-2xl text-sm text-muted">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </div>
      {tabs ? <div>{tabs}</div> : null}
    </header>
  );
}
