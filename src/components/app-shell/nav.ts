export type AppNavIconName =
  | "home"
  | "transactions"
  | "reports"
  | "recurring"
  | "settlements"
  | "investments"
  | "settings"
  | "more";

export type AppNavItem = {
  href: string;
  label: string;
  icon: AppNavIconName;
  betaLabel?: string | null;
  attention?: "review";
  matchStrategy?: "exact" | "prefix";
  activePaths?: Array<{
    href: string;
    matchStrategy: "exact" | "prefix";
  }>;
};

export type AppNavSection = {
  title: string;
  items: AppNavItem[];
};

export type AppNavigation = {
  desktopSections: AppNavSection[];
  mobileItems: AppNavItem[];
  titleItems: AppNavItem[];
};

const primaryItems: AppNavItem[] = [
  { href: "/", label: "Home", icon: "home", matchStrategy: "exact" },
  {
    href: "/transactions",
    label: "Transactions",
    icon: "transactions",
    matchStrategy: "prefix",
    attention: "review",
  },
  { href: "/reports", label: "Reports", icon: "reports", matchStrategy: "prefix" },
];

const moreItems: AppNavItem[] = [
  { href: "/recurring", label: "Recurring", icon: "recurring", matchStrategy: "prefix" },
  { href: "/settlements", label: "Settlements", icon: "settlements", matchStrategy: "prefix" },
  {
    href: "/investments",
    label: "Investments",
    icon: "investments",
    matchStrategy: "prefix",
    betaLabel: "Beta",
  },
  { href: "/settings", label: "Settings", icon: "settings", matchStrategy: "prefix" },
];

const mobileMoreItem: AppNavItem = {
  href: "/more",
  label: "More",
  icon: "more",
  matchStrategy: "exact",
  activePaths: [
    { href: "/more", matchStrategy: "exact" },
    ...moreItems.map((item) => ({
      href: item.href,
      matchStrategy: item.matchStrategy ?? "prefix",
    })),
  ],
};

export function createAppNavigation(): AppNavigation {
  return {
    desktopSections: [
      { title: "Overview", items: primaryItems },
      { title: "Manage", items: moreItems },
    ],
    mobileItems: [...primaryItems, mobileMoreItem],
    titleItems: [...primaryItems, ...moreItems, mobileMoreItem],
  };
}
