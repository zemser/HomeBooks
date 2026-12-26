import type * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react";

import { cn } from "@/lib/cn";

export type StatusBannerTone = "info" | "positive" | "warning" | "negative";

const TONE_STYLES: Record<StatusBannerTone, string> = {
  info: "border-accent-primary/20 bg-accent-soft/70 text-accent-text",
  positive:
    "border-status-positive-border bg-status-positive-bg text-status-positive",
  warning:
    "border-status-warning-border bg-status-warning-bg text-status-warning",
  negative:
    "border-status-negative-border bg-status-negative-bg text-status-negative",
};

const TONE_ICONS: Record<StatusBannerTone, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  info: Info,
  positive: CheckCircle2,
  warning: AlertTriangle,
  negative: AlertCircle,
};

export interface StatusBannerProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  tone?: StatusBannerTone;
  title?: React.ReactNode;
  action?: React.ReactNode;
}

export function StatusBanner({
  tone = "info",
  title,
  action,
  role,
  className,
  children,
  ...props
}: StatusBannerProps) {
  const Icon = TONE_ICONS[tone];
  const resolvedRole = role ?? (tone === "negative" ? "alert" : "status");

  return (
    <div
      role={resolvedRole}
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
        TONE_STYLES[tone],
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden={true} />
        <div className="min-w-0 space-y-0.5">
          {title ? <p className="font-semibold leading-5">{title}</p> : null}
          {children ? (
            <div className="text-sm leading-relaxed">{children}</div>
          ) : null}
        </div>
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  );
}
