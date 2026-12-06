import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

export type SegmentedLinkOption<T extends string = string> = {
  value: T;
  label: string;
  href: ComponentProps<typeof Link>["href"];
  icon?: ReactNode;
  active?: boolean;
  current?: boolean;
  disabled?: boolean;
};

type SegmentedSize = "sm" | "md";

const TRACK_CLASS =
  "inline-flex items-center gap-0.5 rounded-lg border border-default bg-subtle p-1";

const ITEM_SIZE_CLASSES: Record<SegmentedSize, string> = {
  sm: "px-2.5 py-1 text-xs",
  md: "px-3 py-1.5 text-sm",
};

const ITEM_BASE_CLASS =
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-1 focus-visible:ring-offset-subtle";

const ITEM_ACTIVE_CLASS = "bg-surface font-medium text-primary shadow-xs";
const ITEM_INACTIVE_CLASS = "text-muted hover:text-primary";

export type SegmentedLinkControlProps<T extends string> = {
  "aria-label": string;
  options: readonly SegmentedLinkOption<T>[];
  value?: T;
  size?: SegmentedSize;
  onSelect?: (value: T) => void;
  className?: string;
};

export function SegmentedLinkControl<T extends string>({
  "aria-label": ariaLabel,
  options,
  value,
  size = "md",
  onSelect,
  className,
}: SegmentedLinkControlProps<T>) {
  return (
    <nav aria-label={ariaLabel} className={cn(TRACK_CLASS, className)}>
      {options.map((option) => {
        const isCurrent =
          option.current ??
          (option.active ?? (value !== undefined ? option.value === value : false));
        const isActive = Boolean(option.active) || isCurrent;
        const itemClassName = cn(
          ITEM_BASE_CLASS,
          ITEM_SIZE_CLASSES[size],
          isActive ? ITEM_ACTIVE_CLASS : ITEM_INACTIVE_CLASS,
          option.disabled && "cursor-not-allowed opacity-50",
        );

        if (option.disabled) {
          return (
            <span
              key={option.value}
              aria-disabled="true"
              className={itemClassName}
            >
              {option.icon ? (
                <span className="inline-flex shrink-0 items-center" aria-hidden="true">
                  {option.icon}
                </span>
              ) : null}
              <span>{option.label}</span>
            </span>
          );
        }

        return (
          <Link
            key={option.value}
            href={option.href}
            aria-current={isCurrent ? "page" : undefined}
            onNavigate={
              onSelect
                ? (event) => {
                    event.preventDefault();
                    if (!isActive) {
                      onSelect(option.value);
                    }
                  }
                : undefined
            }
            className={itemClassName}
          >
            {option.icon ? (
              <span className="inline-flex shrink-0 items-center" aria-hidden="true">
                {option.icon}
              </span>
            ) : null}
            <span>{option.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
