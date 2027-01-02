import { Suspense } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  PiggyBank,
  Wallet,
} from "lucide-react";

import { RouteDataFallback } from "@/components/app-shell/route-data-fallback";
import { HomeCardFallback } from "@/components/home/home-card-fallback";
import { HomeMonthStepper } from "@/components/home/home-month-stepper";
import { HomePortfolioCard } from "@/components/home/home-portfolio-card";
import { HomeRecentActivity } from "@/components/home/home-recent-activity";
import { HomeRecurringCue } from "@/components/home/home-recurring-cue";
import { HomeTopCategories } from "@/components/home/home-top-categories";
import { MonthlyCloseChecklist } from "@/components/home/monthly-close-checklist";
import {
  getSelectedHomeMonth,
  type HomePageProps,
} from "@/components/home/selected-home-month";
import { SpendingScopeBar } from "@/components/home/spending-scope-bar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBanner } from "@/components/ui/status-banner";
import {
  buildMonthlyCloseSteps,
  getMonthlyCloseHeadline,
} from "@/features/home/monthly-close";
import { getRequestHomeRecurringStatus } from "@/features/home/request-recurring-status";
import { getWorkspaceHomeReportingSnapshot } from "@/features/home/service";
import { describePendingFx } from "@/features/reporting/pending-fx";
import {
  computeSavingsRateBadge,
  formatMonthInputValue,
  formatReportMonthLabel,
  getPendingFxMonthNote,
  SPLIT_BILL_SERVICE_MONTH_NOTE,
} from "@/features/reporting/presentation";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";
import { latestNavigableYearMonth } from "@/lib/dates/months";

async function HomeReporting({ searchParams }: HomePageProps) {
  const month = await getSelectedHomeMonth(searchParams);
  const [reporting, recurring] = await Promise.all([
    withCurrentWorkspaceDb((context, db) =>
      getWorkspaceHomeReportingSnapshot(context, { month }, db),
    ),
    getRequestHomeRecurringStatus(month),
  ]);
  const completion = reporting.completeness;
  const selectedMonthValue = formatMonthInputValue(reporting.selectedMonth);
  const maxMonth = latestNavigableYearMonth(selectedMonthValue);
  const monthLabel = formatReportMonthLabel(reporting.selectedMonth);
  const monthlyClose = buildMonthlyCloseSteps(completion, recurring, reporting.selectedMonth);
  const headline = getMonthlyCloseHeadline(completion, recurring);

  const monthSummary = reporting.monthSummary;
  const savingsRateBadge = monthSummary
    ? computeSavingsRateBadge(monthSummary.incomeTotal, monthSummary.savingsTotal)
    : undefined;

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
        role="region"
        aria-label={`Monthly close for ${monthLabel}`}
        tone={headline.tone}
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>
              {headline.titleSuffix ? `${monthLabel} · ${headline.titleSuffix}` : monthLabel}
            </span>
            {headline.badge ? (
              <Badge tone={headline.badge.tone} size="sm">
                {headline.badge.label}
              </Badge>
            ) : null}
          </span>
        }
        action={
          <ButtonLink href={monthlyClose.currentAction.href} variant="primary" size="md">
            {monthlyClose.currentAction.label}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        }
      >
        <MonthlyCloseChecklist
          key={reporting.selectedMonth}
          close={monthlyClose}
          month={reporting.selectedMonth}
          monthLabel={monthLabel}
        />
      </StatusBanner>

      {reporting.available && monthSummary ? (
        <section className="space-y-4" aria-labelledby="home-monthly-snapshot-heading">
          {completion.pendingFx?.length ? (
            <StatusBanner tone="warning" title="Pending currency conversion">
              {describePendingFx(completion.pendingFx)} {getPendingFxMonthNote(reporting.reportingMode)}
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
                Income, spending, savings, and who or what benefited. {SPLIT_BILL_SERVICE_MONTH_NOTE}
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

      <HomeTopCategories reporting={reporting} monthLabel={monthLabel} />
    </div>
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

        <div className="grid gap-6 sm:grid-cols-2">
          <Suspense fallback={<HomeCardFallback label="Portfolio" />}>
            <HomePortfolioCard />
          </Suspense>
          <Suspense fallback={<HomeCardFallback label="Recurring" />}>
            <HomeRecurringCue searchParams={searchParams} />
          </Suspense>
        </div>

        <Suspense fallback={<HomeCardFallback label="Recent activity" />}>
          <HomeRecentActivity searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
