import Link from "next/link";
import {
  ChevronRight,
  Repeat,
  Scale,
  Settings,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";

type MoreDestination = {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  betaLabel?: string;
};

const moreDestinations: MoreDestination[] = [
  {
    href: "/recurring",
    title: "Recurring",
    description:
      "Manage repeating household transactions and generated entries.",
    icon: Repeat,
  },
  {
    href: "/settlements",
    title: "Settlements",
    description:
      "Review shared balances and settle up between household members.",
    icon: Scale,
  },
  {
    href: "/investments",
    title: "Investments",
    description: "Track investment activity and holdings.",
    icon: TrendingUp,
    betaLabel: "Beta",
  },
  {
    href: "/settings",
    title: "Settings",
    description:
      "Manage your workspace, members, categories, security, and currency.",
    icon: Settings,
  },
];

export default function MorePage() {
  return (
    <main>
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          testId="more-shell"
          eyebrow="More"
          title="More"
          description="Household tools and workspace settings."
        />

        <nav
          className="grid gap-4 sm:grid-cols-2"
          aria-label="More destinations"
        >
          {moreDestinations.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-start gap-4 rounded-xl border border-default bg-surface p-5 shadow-card transition-colors hover:border-strong hover:bg-subtle/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
              >
                <span
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-primary"
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="text-base font-semibold tracking-[-0.015em] text-primary">
                      {item.title}
                    </span>
                    {item.betaLabel ? (
                      <Badge tone="neutral" size="sm">
                        {item.betaLabel}
                      </Badge>
                    ) : null}
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted">
                    {item.description}
                  </span>
                </span>
                <ChevronRight
                  className="mt-1 h-4 w-4 shrink-0 text-caption transition-transform group-hover:text-primary motion-safe:group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </nav>
      </div>
    </main>
  );
}
