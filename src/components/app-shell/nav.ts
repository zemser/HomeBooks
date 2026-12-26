import {
  ArrowLeftRight,
  BarChart3,
  Home,
  LayoutGrid,
  Repeat,
  Scale,
  Settings,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

export type AppNavIconName =
  | "home"
  | "transactions"
  | "reports"
  | "recurring"
  | "settlements"
  | "investments"
  | "settings"
  | "more";

export const APP_NAV_ICONS: Record<AppNavIconName, LucideIcon> = {
  home: Home,
  transactions: ArrowLeftRight,
  reports: BarChart3,
  recurring: Repeat,
  settlements: Scale,
  investments: TrendingUp,
  settings: Settings,
  more: LayoutGrid,
};

export type AppNavItem = {
  href: string;
  label: string;
  description?: string;
  icon: AppNavIconName;
  betaLabel?: string | null;
  attention?: "review";
  visibility?: "multi-member";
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

const wealthItems: AppNavItem[] = [
  {
    href: "/investments",
    label: "Investments",
    description: "Track investment activity and holdings.",
    icon: "investments",
    matchStrategy: "prefix",
    betaLabel: "Beta",
  },
];

const householdItems: AppNavItem[] = [
  {
    href: "/recurring",
    label: "Recurring",
    description:
      "Manage repeating household transactions and generated entries.",
    icon: "recurring",
    matchStrategy: "prefix",
  },
  {
    href: "/settlements",
    label: "Settlements",
    description: "Split shared expenses once someone joins your household.",
    icon: "settlements",
    matchStrategy: "prefix",
    visibility: "multi-member",
  },
];

const workspaceItems: AppNavItem[] = [
  {
    href: "/settings",
    label: "Settings",
    description:
      "Manage your workspace, members, categories, security, and currency.",
    icon: "settings",
    matchStrategy: "prefix",
  },
];

const moreItems: AppNavItem[] = [
  ...wealthItems,
  ...householdItems,
  ...workspaceItems,
];

export const moreDestinationSections: readonly AppNavSection[] = [
  { title: "Wealth", items: wealthItems },
  { title: "Household", items: householdItems },
  { title: "Workspace", items: workspaceItems },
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
      { title: "Wealth", items: wealthItems },
      { title: "Household", items: householdItems },
    ],
    mobileItems: [...primaryItems, mobileMoreItem],
    titleItems: [...primaryItems, ...moreItems, mobileMoreItem],
  };
}
