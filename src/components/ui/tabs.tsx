"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  type ComponentProps,
  type MouseEventHandler,
  type PointerEventHandler,
  type ReactNode,
} from "react";
import {
  Tab as AriaTab,
  TabList as AriaTabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
  type TabListProps as AriaTabListProps,
  type TabPanelProps as AriaTabPanelProps,
  type TabProps as AriaTabProps,
  type TabsProps as AriaTabsProps,
} from "react-aria-components/Tabs";

import { cn } from "@/lib/cn";

export type TabsVariant = "underline" | "pill";

const TabsVariantContext = createContext<TabsVariant>("underline");

const TAB_LIST_STYLES: Record<TabsVariant, string> = {
  underline: "flex items-center gap-1 overflow-x-auto border-b border-default",
  pill: "inline-flex items-center gap-1 overflow-x-auto rounded-xl border border-default bg-subtle p-1",
};

const TAB_ITEM_BASE =
  "relative inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent-primary data-[focus-visible]:ring-offset-1 data-[focus-visible]:ring-offset-surface data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50";

const TAB_ITEM_VARIANTS: Record<TabsVariant, string> = {
  underline:
    "-mb-px border-b-2 border-transparent px-3.5 py-2.5 text-muted hover:text-primary data-[selected]:border-accent-primary data-[selected]:text-primary",
  pill: "rounded-lg px-3 py-1.5 text-muted hover:text-primary data-[selected]:bg-surface data-[selected]:text-primary data-[selected]:shadow-card",
};

const LINK_TAB_ACTIVE_VARIANTS: Record<TabsVariant, string> = {
  underline: "border-accent-primary text-primary",
  pill: "bg-surface text-primary shadow-card",
};

function resolveClassName<T>(
  className: string | ((renderProps: T) => string) | undefined,
  renderProps: T,
) {
  return typeof className === "function" ? className(renderProps) : className;
}

export type TabsProps = AriaTabsProps & {
  variant?: TabsVariant;
};

export function Tabs({ variant = "underline", className, ...props }: TabsProps) {
  return (
    <TabsVariantContext.Provider value={variant}>
      <AriaTabs
        {...props}
        className={(renderProps) =>
          cn("flex flex-col gap-4", resolveClassName(className, renderProps))
        }
      />
    </TabsVariantContext.Provider>
  );
}

export type TabListProps<T extends object> = AriaTabListProps<T> & {
  variant?: TabsVariant;
};

export function TabList<T extends object>({
  variant,
  className,
  ...props
}: TabListProps<T>) {
  const inheritedVariant = useContext(TabsVariantContext);
  const resolvedVariant = variant ?? inheritedVariant;

  return (
    <TabsVariantContext.Provider value={resolvedVariant}>
      <AriaTabList
        {...props}
        className={(renderProps) =>
          cn(
            TAB_LIST_STYLES[resolvedVariant],
            resolveClassName(className, renderProps),
          )
        }
      />
    </TabsVariantContext.Provider>
  );
}

export type TabProps = AriaTabProps & {
  variant?: TabsVariant;
  icon?: ReactNode;
  badge?: ReactNode;
};

export function Tab({
  variant,
  icon,
  badge,
  className,
  children,
  ...props
}: TabProps) {
  const inheritedVariant = useContext(TabsVariantContext);
  const resolvedVariant = variant ?? inheritedVariant;

  return (
    <AriaTab
      {...props}
      className={(renderProps) =>
        cn(
          TAB_ITEM_BASE,
          TAB_ITEM_VARIANTS[resolvedVariant],
          resolveClassName(className, renderProps),
        )
      }
    >
      {(renderProps) => {
        const content =
          typeof children === "function" ? children(renderProps) : children;
        return (
          <>
            {icon ? (
              <span className="inline-flex shrink-0 items-center" aria-hidden="true">
                {icon}
              </span>
            ) : null}
            <span>{content}</span>
            {badge ? <span className="inline-flex shrink-0 items-center">{badge}</span> : null}
          </>
        );
      }}
    </AriaTab>
  );
}

export type TabPanelProps = AriaTabPanelProps;

export function TabPanel({ className, ...props }: TabPanelProps) {
  return (
    <AriaTabPanel
      {...props}
      className={(renderProps) =>
        cn(
          "rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent-primary",
          resolveClassName(className, renderProps),
        )
      }
    />
  );
}

export type LinkTabsProps = {
  "aria-label": string;
  variant?: TabsVariant;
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
    <TabsVariantContext.Provider value={variant}>
      <nav
        aria-label={ariaLabel}
        className={cn(TAB_LIST_STYLES[variant], className)}
      >
        {children}
      </nav>
    </TabsVariantContext.Provider>
  );
}

type NextLinkProps = ComponentProps<typeof Link>;

export type LinkTabProps = {
  href: NextLinkProps["href"];
  active?: boolean;
  current?: boolean;
  variant?: TabsVariant;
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
  active = false,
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
  const inheritedVariant = useContext(TabsVariantContext);
  const resolvedVariant = variant ?? inheritedVariant;
  const isCurrent = current ?? active;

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
        TAB_ITEM_BASE,
        TAB_ITEM_VARIANTS[resolvedVariant],
        active && LINK_TAB_ACTIVE_VARIANTS[resolvedVariant],
        className,
      )}
    >
      {icon ? (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
      {badge ? <span className="inline-flex shrink-0 items-center">{badge}</span> : null}
    </Link>
  );
}
