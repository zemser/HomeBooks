import Link from "next/link";
import type {
  ComponentProps,
  MouseEventHandler,
  PointerEventHandler,
  ReactNode,
} from "react";

import { cn } from "@/lib/cn";

export type LinkTabsVariant = "underline" | "pill";

const LINK_TAB_LIST_STYLES: Record<LinkTabsVariant, string> = {
  underline: "flex items-center gap-1 overflow-x-auto border-b border-default",
  pill: "inline-flex items-center gap-1 overflow-x-auto rounded-xl border border-default bg-subtle p-1",
};

const LINK_TAB_ITEM_BASE =
  "relative inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface";

const LINK_TAB_ITEM_VARIANTS: Record<LinkTabsVariant, string> = {
  underline:
    "-mb-px border-b-2 border-transparent px-3.5 py-2.5 text-muted hover:text-primary",
  pill: "rounded-lg px-3 py-1.5 text-muted hover:text-primary",
};

const LINK_TAB_ACTIVE_VARIANTS: Record<LinkTabsVariant, string> = {
  underline: "border-accent-primary text-primary",
  pill: "bg-surface text-primary shadow-card",
};

const INHERITED_LINK_TAB_BASE =
  "-mb-px border-b-2 border-transparent px-3.5 py-2.5 text-muted hover:text-primary group-data-[variant=pill]/link-tabs:mb-0 group-data-[variant=pill]/link-tabs:rounded-lg group-data-[variant=pill]/link-tabs:border-b-0 group-data-[variant=pill]/link-tabs:px-3 group-data-[variant=pill]/link-tabs:py-1.5";

const INHERITED_LINK_TAB_ACTIVE =
  "border-accent-primary text-primary group-data-[variant=pill]/link-tabs:border-transparent group-data-[variant=pill]/link-tabs:bg-surface group-data-[variant=pill]/link-tabs:shadow-card";

export type LinkTabsProps = {
  "aria-label": string;
  variant?: LinkTabsVariant;
  className?: string;
  children: ReactNode;
};

export function LinkTabs({
  "aria-label": ariaLabel,
  variant = "underline",
  className,
  children,
}: LinkTabsProps) {
  return (
    <nav
      aria-label={ariaLabel}
      data-variant={variant}
      className={cn("group/link-tabs", LINK_TAB_LIST_STYLES[variant], className)}
    >
      {children}
    </nav>
  );
}

type NextLinkProps = ComponentProps<typeof Link>;

export function resolveLinkTabState({
  active,
  current,
}: {
  active?: boolean;
  current?: boolean;
}) {
  const isCurrent = current ?? active ?? false;
  return { isCurrent, isActive: active ?? isCurrent };
}

export type LinkTabProps = {
  href: NextLinkProps["href"];
  active?: boolean;
  current?: boolean;
  variant?: LinkTabsVariant;
  icon?: ReactNode;
  badge?: ReactNode;
  replace?: boolean;
  scroll?: boolean;
  onPointerDown?: PointerEventHandler<HTMLAnchorElement>;
  onNavigate?: NextLinkProps["onNavigate"];
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  className?: string;
  children: ReactNode;
};

export function LinkTab({
  href,
  active,
  current,
  variant,
  icon,
  badge,
  replace,
  scroll,
  onPointerDown,
  onNavigate,
  onClick,
  className,
  children,
}: LinkTabProps) {
  const { isCurrent, isActive } = resolveLinkTabState({ active, current });

  return (
    <Link
      href={href}
      replace={replace}
      scroll={scroll}
      aria-current={isCurrent ? "page" : undefined}
      onPointerDown={onPointerDown}
      onNavigate={onNavigate}
      onClick={onClick}
      className={cn(
        LINK_TAB_ITEM_BASE,
        variant ? LINK_TAB_ITEM_VARIANTS[variant] : INHERITED_LINK_TAB_BASE,
        isActive &&
          (variant ? LINK_TAB_ACTIVE_VARIANTS[variant] : INHERITED_LINK_TAB_ACTIVE),
        className,
      )}
    >
      {icon ? (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
      {badge ? <span className="inline-flex shrink-0 items-center empty:hidden">{badge}</span> : null}
    </Link>
  );
}
