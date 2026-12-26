import Link from "next/link";
import { ChevronRight } from "lucide-react";

import {
  APP_NAV_ICONS,
  moreDestinationSections,
  type AppNavItem,
} from "@/components/app-shell/nav";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";

function MoreDestinationLink({ item }: { item: AppNavItem }) {
  const Icon = APP_NAV_ICONS[item.icon];

  return (
    <Link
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
            {item.label}
          </span>
          {item.betaLabel ? (
            <Badge tone="neutral" size="sm">
              {item.betaLabel}
            </Badge>
          ) : null}
        </span>
        {item.description ? (
          <span className="mt-1 block text-sm leading-relaxed text-muted">
            {item.description}
          </span>
        ) : null}
      </span>
      <ChevronRight
        className="mt-1 h-4 w-4 shrink-0 text-caption transition-transform group-hover:text-primary motion-safe:group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </Link>
  );
}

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

        {moreDestinationSections.map((section) => {
          const headingId = `more-section-${section.title.toLowerCase()}`;
          return (
            <section key={section.title} className="flex flex-col gap-3" aria-labelledby={headingId}>
              <h2
                id={headingId}
                className="text-[11px] font-semibold uppercase tracking-[0.08em] text-caption"
              >
                {section.title}
              </h2>
              <nav className="grid gap-4 sm:grid-cols-2" aria-label={`${section.title} destinations`}>
                {section.items.map((item) => (
                  <MoreDestinationLink item={item} key={item.href} />
                ))}
              </nav>
            </section>
          );
        })}
      </div>
    </main>
  );
}
