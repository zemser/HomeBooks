import Link from "next/link";
import { ArrowRight, ChevronRight, FileSpreadsheet } from "lucide-react";

import { LocalTimestamp } from "@/components/home/local-timestamp";
import {
  getSelectedHomeMonth,
  type HomePageProps,
} from "@/components/home/selected-home-month";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getWorkspaceHomeActivitySnapshot } from "@/features/home/service";
import { formatMonthInputValue } from "@/features/reporting/presentation";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

export async function HomeRecentActivity({ searchParams }: HomePageProps) {
  const month = await getSelectedHomeMonth(searchParams);
  const activity = await withCurrentWorkspaceDb((context, db) =>
    getWorkspaceHomeActivitySnapshot(context, { month }, db),
  );

  return (
    <Card as="article" padding="none">
      <CardHeader className="px-5 pt-5 pb-4">
        <div className="min-w-0 space-y-1">
          <CardTitle>Recent activity</CardTitle>
          <CardDescription>Saved bank imports affecting the selected month.</CardDescription>
        </div>
        <CardAction>
          <ButtonLink variant="ghost" size="sm" href="/transactions">
            Open transactions
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </CardAction>
      </CardHeader>

      {activity.latestImports.length === 0 ? (
        <div className="border-t border-default">
          <EmptyState
            variant="plain"
            headingLevel="h3"
            className="py-8"
            icon={<FileSpreadsheet />}
            title="No recent imports"
            description="No saved imports affect this month."
          />
        </div>
      ) : (
        <ul className="divide-y divide-default border-t border-default">
          {activity.latestImports.map((item) => (
            <li key={item.id}>
              <Link
                href={
                  item.reviewPendingCount > 0
                    ? `/transactions/review?import=${encodeURIComponent(item.id)}`
                    : `/transactions/all?month=${formatMonthInputValue(month)}`
                }
                className="group flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary/40"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-subtle text-muted"
                    aria-hidden="true"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <span
                      dir="auto"
                      className="block truncate text-sm font-medium text-primary group-hover:text-accent-text"
                    >
                      {item.originalFilename}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={item.reviewPendingCount > 0 ? "warning" : "positive"}
                        size="sm"
                      >
                        {item.reviewPendingCount > 0
                          ? `${item.reviewPendingCount} need review`
                          : `${item.transactionCount} transaction${item.transactionCount === 1 ? "" : "s"} ready`}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <LocalTimestamp
                    iso={item.createdAt}
                    className="tabular-nums-lining text-xs text-caption"
                  />
                  <ChevronRight
                    className="h-4 w-4 text-caption transition-transform group-hover:text-primary motion-safe:group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
