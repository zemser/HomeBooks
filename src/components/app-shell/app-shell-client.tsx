"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, use } from "react";
import { RouterProvider } from "react-aria-components";

import { AccountControlPlacementProvider } from "@/components/app-shell/account-control";
import { GlobalAddMenu } from "@/components/app-shell/global-add-menu";
import {
  APP_NAV_ICONS,
  type AppNavigation,
  type AppNavItem,
  type AppNavSection,
} from "@/components/app-shell/nav";
import { BrandMark } from "@/components/brand/brand-mark";
import { Badge } from "@/components/ui/badge";
import { PRODUCT_NAME } from "@/lib/brand";
import { cn } from "@/lib/cn";

type AppShellClientProps = {
  headerAccount: React.ReactNode;
  multiMemberNav: React.ReactNode;
  navigation: AppNavigation;
  reviewBadge: React.ReactNode;
  sidebarAccount: React.ReactNode;
  children: React.ReactNode;
};

function matchesPath(
  pathname: string,
  href: string,
  matchStrategy: "exact" | "prefix",
) {
  if (matchStrategy === "exact") return pathname === href;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isActivePath(pathname: string, item: AppNavItem) {
  const activePaths = item.activePaths ?? [
    { href: item.href, matchStrategy: item.matchStrategy ?? "prefix" },
  ];
  return activePaths.some((path) =>
    matchesPath(pathname, path.href, path.matchStrategy),
  );
}

function AttentionBadge({
  item,
  reviewBadge,
}: {
  item: AppNavItem;
  reviewBadge: React.ReactNode;
}) {
  return item.attention === "review" ? reviewBadge : null;
}

function MobileNavItem({
  item,
  pathname,
  reviewBadge,
}: {
  item: AppNavItem;
  pathname: string;
  reviewBadge: React.ReactNode;
}) {
  const active = isActivePath(pathname, item);
  const Icon = APP_NAV_ICONS[item.icon];

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40",
        active ? "font-semibold text-accent-primary" : "font-medium text-muted hover:text-primary",
      )}
    >
      <span
        className={cn(
          "relative inline-flex h-7 w-11 items-center justify-center rounded-full transition-colors",
          active ? "bg-accent-soft text-accent-primary" : "text-muted group-hover:text-primary",
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
        <span className="pointer-events-none absolute -top-1 -right-2.5 scale-90 empty:hidden">
          <AttentionBadge item={item} reviewBadge={reviewBadge} />
        </span>
      </span>
      <span className="text-[11px] leading-tight">{item.label}</span>
    </Link>
  );
}

function DesktopNavLink({
  item,
  pathname,
  reviewBadge,
}: {
  item: AppNavItem;
  pathname: string;
  reviewBadge: React.ReactNode;
}) {
  const active = isActivePath(pathname, item);
  const Icon = APP_NAV_ICONS[item.icon];

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40",
        active
          ? "bg-accent-soft font-semibold text-accent-text"
          : "font-medium text-muted hover:bg-subtle hover:text-primary",
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <Icon
          className={cn(
            "h-[18px] w-[18px] shrink-0 transition-colors",
            active
              ? "text-accent-primary"
              : "text-caption group-hover:text-primary",
          )}
          aria-hidden="true"
        />
        <span className="truncate">{item.label}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {item.betaLabel ? (
          <Badge tone="neutral" size="sm">
            {item.betaLabel}
          </Badge>
        ) : null}
        <AttentionBadge item={item} reviewBadge={reviewBadge} />
      </span>
    </Link>
  );
}

type MultiMemberNavValue = {
  items: AppNavItem[];
  pathname: string;
  reviewBadge: React.ReactNode;
};

const MultiMemberNavContext = createContext<MultiMemberNavValue | null>(null);

export function MultiMemberNavLinks() {
  const value = use(MultiMemberNavContext);
  if (!value) return null;

  return value.items.map((item) => (
    <DesktopNavLink
      item={item}
      key={item.href}
      pathname={value.pathname}
      reviewBadge={value.reviewBadge}
    />
  ));
}

function DesktopNavSection({
  multiMemberNav,
  pathname,
  reviewBadge,
  section,
}: {
  multiMemberNav: React.ReactNode;
  pathname: string;
  reviewBadge: React.ReactNode;
  section: AppNavSection;
}) {
  const alwaysVisibleItems = section.items.filter((item) => !item.visibility);
  const multiMemberItems = section.items.filter(
    (item) => item.visibility === "multi-member",
  );

  return (
    <div className="flex flex-col gap-1">
      <p className="mb-0.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-caption">
        {section.title}
      </p>
      <div className="flex flex-col gap-0.5">
        {alwaysVisibleItems.map((item) => (
          <DesktopNavLink
            item={item}
            key={item.href}
            pathname={pathname}
            reviewBadge={reviewBadge}
          />
        ))}
        {multiMemberItems.length > 0 ? (
          <MultiMemberNavContext
            value={{ items: multiMemberItems, pathname, reviewBadge }}
          >
            {multiMemberNav}
          </MultiMemberNavContext>
        ) : null}
      </div>
    </div>
  );
}

export function AppShellClient({
  headerAccount,
  multiMemberNav,
  navigation,
  reviewBadge,
  sidebarAccount,
  children,
}: AppShellClientProps) {
  const pathname = usePathname();
  const router = useRouter();
  const navigateFromMenuLink = (href: string) => {
    if (href.startsWith("/api/")) {
      window.location.assign(href);
      return;
    }
    router.push(href);
  };
  const currentItem = navigation.titleItems.find((item) =>
    isActivePath(pathname, item),
  );

  return (
    <RouterProvider navigate={navigateFromMenuLink}>
      <div
        className="app-shell grid min-h-screen bg-canvas text-primary min-[1025px]:grid-cols-[260px_minmax(0,1fr)] not-min-[1025px]:block"
        data-testid="app-shell"
      >
        <aside className="sticky top-0 hidden h-screen flex-col border-r border-default bg-surface px-3.5 py-4 min-[1025px]:flex">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
          >
            <BrandMark />
            <span className="min-w-0">
              <strong className="block truncate text-sm font-semibold tracking-[-0.025em] text-primary">
                {PRODUCT_NAME}
              </strong>
              <span className="block truncate text-xs text-muted">
                Household finance
              </span>
            </span>
          </Link>

          <div className="mt-4">
            <GlobalAddMenu layout="sidebar" />
          </div>

          <nav
            className="mt-5 flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto"
            aria-label="Primary application"
          >
            {navigation.desktopSections.map((section) => (
              <DesktopNavSection
                key={section.title}
                multiMemberNav={multiMemberNav}
                pathname={pathname}
                reviewBadge={reviewBadge}
                section={section}
              />
            ))}
          </nav>

          <div className="app-sidebar-footer mt-4 min-w-0 border-t border-default pt-3">
            <AccountControlPlacementProvider placement="top start">
              {sidebarAccount}
            </AccountControlPlacementProvider>
          </div>
        </aside>

        <div className="flex min-h-screen min-w-0 flex-col">
          <header
            className="app-mobile-header sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-default bg-surface/92 px-4 py-2.5 shadow-none backdrop-blur-md min-[1025px]:hidden"
            data-translucent-surface=""
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <BrandMark size="sm" />
              <div className="min-w-0">
                <p className="m-0 text-[11px] font-semibold uppercase leading-none tracking-[0.08em] text-caption">
                  {PRODUCT_NAME}
                </p>
                <h1 className="m-0 mt-0.5 truncate text-base font-semibold leading-tight tracking-[-0.02em] text-primary">
                  {currentItem?.label ?? "Home"}
                </h1>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <GlobalAddMenu layout="header" />
              <AccountControlPlacementProvider placement="bottom end">
                {headerAccount}
              </AccountControlPlacementProvider>
            </div>
          </header>

          <div className="app-main-scroll min-w-0 flex-1 overflow-x-hidden not-min-[1025px]:pb-[calc(6rem+env(safe-area-inset-bottom))]">
            {children}
          </div>

          <nav
            className="app-mobile-nav fixed inset-x-0 bottom-0 z-40 grid max-w-none grid-cols-4 gap-1 rounded-none border-0 border-t border-default bg-surface/92 px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-none backdrop-blur-md min-[1025px]:hidden"
            data-translucent-surface=""
            aria-label="Primary mobile navigation"
          >
            {navigation.mobileItems.map((item) => (
              <MobileNavItem
                item={item}
                key={item.href}
                pathname={pathname}
                reviewBadge={reviewBadge}
              />
            ))}
          </nav>
        </div>
      </div>
    </RouterProvider>
  );
}
