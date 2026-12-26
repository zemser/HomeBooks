import Link from "next/link";
import { cache, Suspense } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  FileSpreadsheet,
  PieChart,
  PiggyBank,
  Wallet,
} from "lucide-react";

import { RouteDataFallback } from "@/components/app-shell/route-data-fallback";
import { HomeMonthStepper } from "@/components/home/home-month-stepper";
import { LocalTimestamp } from "@/components/home/local-timestamp";
import { SpendingScopeBar } from "@/components/home/spending-scope-bar";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { MoneyAmount } from "@/components/ui/money-amount";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import {
  StatusBanner,
  type StatusBannerTone,
} from "@/components/ui/status-banner";
import {
  getWorkspaceHomeActivitySnapshot,
  getWorkspaceHomeReportingSnapshot,
} from "@/features/home/service";
import { buildReportsHref } from "@/features/reporting/line-item-slice";
import {
  getLatestFinancialActivityMonth,
  normalizeMonthInput,
  type MonthCompletenessStatus,
} from "@/features/reporting/monthly-report";
import { describePendingFx } from "@/features/reporting/pending-fx";
import {
  formatMonthInputValue,
  formatReportMonthLabel,
  getMonthCompletenessNextAction,
  getMonthCompletenessPresentation,
  getMonthCompletenessProgressCopy,
} from "@/features/reporting/presentation";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";
import { cn } from "@/lib/cn";
import { latestNavigableYearMonth } from "@/lib/dates/months";

type HomePageProps = {
  searchParams: Promise<{
    month?: string | string[];
  }>;
};

const COMPLETENESS_BANNER_TONE: Record<MonthCompletenessStatus, StatusBannerTone> = {
  complete: "positive",
  in_progress: "warning",
  empty: "info",
};

const PRESENTATION_BADGE_TONE: Record<"success" | "warning" | "neutral", BadgeTone> = {
  success: "positive",
  warning: "warning",
  neutral: "neutral",
};

const TOP_CATEGORY_BAR_CLASSES = ["bg-chart-1", "bg-chart-2", "bg-chart-3"] as const;

const MONTH_PARAM_PATTERN = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;

function buildReportTarget(month: string) {
  return `/reports?month=${formatMonthInputValue(month)}&mode=payment_date`;
}

function parseMonthParam(value: string | string[] | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const match = MONTH_PARAM_PATTERN.exec(trimmed);
  if (!match) return null;

  const monthNumber = Number(match[2]);
  if (monthNumber < 1 || monthNumber > 12) return null;

  try {
    const normalized = normalizeMonthInput(trimmed);
    return normalized.startsWith(`${match[1]}-${match[2]}-`) ? normalized : null;
  } catch {
    return null;
  }
}

function computeSavingsRateBadge(
  incomeTotal: number,
  savingsTotal: number,
): { label: string; tone: BadgeTone } | undefined {
  if (incomeTotal <= 0) {
    return undefined;
  }

  const roundedRate = Math.round((savingsTotal / incomeTotal) * 100) || 0;
  const tone: BadgeTone =
    roundedRate > 0 ? "positive" : roundedRate < 0 ? "negative" : "neutral";

  return {
    label: `${roundedRate}% saved`,
    tone,
  };
}

const getSelectedHomeMonth = cache(async (searchParams: HomePageProps["searchParams"]) => {
  const params = await searchParams;
  const parsed = parseMonthParam(params.month);
  if (parsed) {
    return parsed;
  }

  return withCurrentWorkspaceDb((context, db) =>
    getLatestFinancialActivityMonth(context, db),
  );
});

async function HomeReporting({ searchParams }: HomePageProps) {
  const month = await getSelectedHomeMonth(searchParams);
  const reporting = await withCurrentWorkspaceDb((context, db) =>
    getWorkspaceHomeReportingSnapshot(context, { month }, db),
  );
  const completion = reporting.completeness;
  const selectedMonthValue = formatMonthInputValue(reporting.selectedMonth);
  const maxMonth = latestNavigableYearMonth(selectedMonthValue);
  const monthLabel = formatReportMonthLabel(reporting.selectedMonth);
  const statusPresentation = getMonthCompletenessPresentation(completion.status);
  const nextAction = getMonthCompletenessNextAction(completion, reporting.selectedMonth);
  const bannerTone = COMPLETENESS_BANNER_TONE[completion.status];
  const badgeTone = PRESENTATION_BADGE_TONE[statusPresentation.tone];

  const monthSummary = reporting.monthSummary;
  const savingsRateBadge = monthSummary
    ? computeSavingsRateBadge(monthSummary.incomeTotal, monthSummary.savingsTotal)
    : undefined;

  const positiveCategoryTotal = reporting.topSpendingCategories.reduce(
    (sum, item) => sum + Math.max(0, item.expenseTotal),
    0,
  );
  const categoryBarDenominator = Math.max(
    monthSummary?.expenseTotal ?? 0,
    positiveCategoryTotal,
  );

  return (
    <div className="flex flex-col gap-6" data-testid="home-content">
      <Card padding="md">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <span
              dir="auto"
              className="block text-xs font-medium uppercase tracking-[0.06em] text-caption"
            >
              {reporting.workspaceName}
            </span>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-primary">
              {monthLabel}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Choose the month you want to finish or understand.
            </p>
          </div>
          <HomeMonthStepper
            value={selectedMonthValue}
            max={maxMonth}
            className="shrink-0"
          />
        </div>
      </Card>

      <StatusBanner
        tone={bannerTone}
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{monthLabel}</span>
            <Badge tone={badgeTone} size="sm">
              {statusPresentation.label}
            </Badge>
          </span>
        }
        action={
          <ButtonLink href={nextAction.href} variant="primary" size="md">
            {nextAction.label}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        }
      >
        {getMonthCompletenessProgressCopy(completion)}
      </StatusBanner>

      {reporting.available && monthSummary ? (
        <section className="space-y-4" aria-labelledby="home-monthly-snapshot-heading">
          {completion.pendingFx?.length ? (
            <StatusBanner tone="warning" title="Pending currency conversion">
              {describePendingFx(completion.pendingFx)}
            </StatusBanner>
          ) : null}

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2
                id="home-monthly-snapshot-heading"
                className="text-lg font-semibold tracking-[-0.02em] text-primary"
              >
                Monthly snapshot
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                Income, spending, savings, and who or what benefited.
              </p>
            </div>
            {completion.status === "in_progress" ? (
              <Badge tone="warning" size="sm">
                Based on reviewed transactions
              </Badge>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <KpiCard
              tier="primary"
              label="Income"
              amount={monthSummary.incomeTotal}
              currency={monthSummary.workspaceCurrency}
              moneyTone="neutral"
              icon={<ArrowDownLeft />}
            />
            <KpiCard
              tier="primary"
              label="Total spent"
              amount={monthSummary.expenseTotal}
              currency={monthSummary.workspaceCurrency}
              moneyTone="neutral"
              icon={<ArrowUpRight />}
            />
            <KpiCard
              tier="primary"
              label="Saved"
              amount={monthSummary.savingsTotal}
              currency={monthSummary.workspaceCurrency}
              moneyTone="auto"
              signDisplay="exceptZero"
              icon={<PiggyBank />}
              badge={savingsRateBadge}
            />
          </div>

          {reporting.spendingScopes.length > 0 ? (
            <Card padding="md">
              <CardHeader>
                <CardTitle as="h3">Spending by scope</CardTitle>
              </CardHeader>
              <CardContent>
                <SpendingScopeBar
                  scopes={reporting.spendingScopes}
                  currency={reporting.workspaceCurrency}
                />
              </CardContent>
            </Card>
          ) : null}
        </section>
      ) : (
        <EmptyState
          icon={<Wallet />}
          title="No monthly snapshot yet"
          description="The monthly snapshot will appear after activity is added."
          actions={
            <ButtonLink href="/transactions" variant="secondary" size="sm">
              Import transactions
            </ButtonLink>
          }
        />
      )}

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
              href={buildReportTarget(reporting.selectedMonth)}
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
                      "payment_date",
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
    </div>
  );
}

async function HomeRecentActivity({ searchParams }: HomePageProps) {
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

function HomeCardFallback({ label }: { label: string }) {
  return (
    <Card as="article" aria-busy="true" aria-label={`Loading ${label}`} className="space-y-4">
      <span className="sr-only" role="status">
        Loading {label}…
      </span>
      <div className="flex items-center justify-between gap-3" aria-hidden="true">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3.5 w-60 max-w-full" />
        </div>
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
      <SkeletonText lines={3} />
    </Card>
  );
}

export default function HomePage({ searchParams }: HomePageProps) {
  return (
    <main>
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          testId="home-shell"
          eyebrow="Home"
          title="Good to see you."
          description="Your household workspace at a glance."
        />

        <Suspense fallback={<RouteDataFallback label="Selected month" />}>
          <HomeReporting searchParams={searchParams} />
        </Suspense>

        <Suspense fallback={<HomeCardFallback label="Recent activity" />}>
          <HomeRecentActivity searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
