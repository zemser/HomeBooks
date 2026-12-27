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
import {
  getSelectedHomeMonth,
  type HomePageProps,
} from "@/components/home/selected-home-month";
import { SpendingScopeBar } from "@/components/home/spending-scope-bar";
import { Badge, type BadgeTone } from "@/components/ui/badge";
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
import {
  StatusBanner,
  type StatusBannerTone,
} from "@/components/ui/status-banner";
import { getWorkspaceHomeReportingSnapshot } from "@/features/home/service";
import type { MonthCompletenessStatus } from "@/features/reporting/monthly-report";
import { describePendingFx } from "@/features/reporting/pending-fx";
import {
  computeSavingsRateBadge,
  formatMonthInputValue,
  formatReportMonthLabel,
  getMonthCompletenessNextAction,
  getMonthCompletenessPresentation,
  getMonthCompletenessProgressCopy,
} from "@/features/reporting/presentation";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";
import { latestNavigableYearMonth } from "@/lib/dates/months";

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
