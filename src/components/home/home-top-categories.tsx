import Link from "next/link";
import { ArrowRight, ChevronRight, PieChart } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MoneyAmount } from "@/components/ui/money-amount";
import type { WorkspaceHomeReportingSnapshot } from "@/features/home/types";
import { buildReportsHref } from "@/features/reporting/line-item-slice";
import { formatMonthInputValue } from "@/features/reporting/presentation";
import type { ReportingViewMode } from "@/features/reporting/report-values";
import { cn } from "@/lib/cn";

const TOP_CATEGORY_BAR_CLASSES = ["bg-chart-1", "bg-chart-2", "bg-chart-3"] as const;

function buildReportTarget(month: string, mode: ReportingViewMode) {
  return `/reports?month=${formatMonthInputValue(month)}&mode=${mode}`;
}

type HomeTopCategoriesProps = {
  reporting: WorkspaceHomeReportingSnapshot;
  monthLabel: string;
};

export function HomeTopCategories({ reporting, monthLabel }: HomeTopCategoriesProps) {
  const positiveCategoryTotal = reporting.topSpendingCategories.reduce(
    (sum, item) => sum + Math.max(0, item.expenseTotal),
    0,
  );
  const categoryBarDenominator = Math.max(
    reporting.monthSummary?.expenseTotal ?? 0,
    positiveCategoryTotal,
  );

  return (
    <Card padding="none">
      <CardHeader className="px-5 pt-5 pb-4">
        <div className="min-w-0 space-y-1">
          <CardTitle>Top spending categories</CardTitle>
          <CardDescription>
            The three largest reviewed categories in {monthLabel}.
          </CardDescription>
        </div>
        <CardAction>
          <ButtonLink
            variant="ghost"
            size="sm"
            href={buildReportTarget(reporting.selectedMonth, reporting.reportingMode)}
          >
            See category detail
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </CardAction>
      </CardHeader>

      {reporting.topSpendingCategories.length === 0 ? (
        <div className="border-t border-default">
          <EmptyState
            variant="plain"
            headingLevel="h3"
            className="py-8"
            icon={<PieChart />}
            title="No spending categories yet"
            description="No reportable spending exists for this month yet."
          />
        </div>
      ) : (
        <ul className="divide-y divide-default border-t border-default">
          {reporting.topSpendingCategories.map((category, index) => {
            const positiveExpense = Math.max(0, category.expenseTotal);
            const sharePercent =
              categoryBarDenominator > 0
                ? Math.min(100, Math.max(0, (positiveExpense / categoryBarDenominator) * 100))
                : 0;
            const barClass = TOP_CATEGORY_BAR_CLASSES[index % TOP_CATEGORY_BAR_CLASSES.length];

            return (
              <li key={category.categoryId ?? category.category}>
                <Link
                  href={buildReportsHref(
                    "month",
                    reporting.selectedMonth,
                    reporting.reportingMode,
                    { kind: "expense", categoryId: category.categoryId ?? "uncategorized" },
                    true,
                  )}
                  className="home-category-link group flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-subtle/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary/40"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span dir="auto" className="truncate text-sm font-medium text-primary">
                        {category.category}
                      </span>
                      <span
                        dir="ltr"
                        className="tabular-nums-lining shrink-0 text-xs text-caption"
                      >
                        {category.itemCount} item{category.itemCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full bg-subtle"
                      aria-hidden="true"
                    >
                      <div
                        className={cn("h-full rounded-full", barClass)}
                        style={{ width: `${sharePercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <MoneyAmount
                      amount={category.expenseTotal}
                      currency={reporting.workspaceCurrency}
                      size="sm"
                      className="font-semibold text-primary"
                    />
                    <ChevronRight
                      className="h-4 w-4 text-caption transition-transform group-hover:text-primary motion-safe:group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
