import { describePendingFx } from "@/features/reporting/pending-fx";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowDownLeft, ArrowUpRight, PieChart, PiggyBank } from "lucide-react";

import { AdvancedMonthlyReporting } from "@/components/reports/advanced-monthly-reporting";
import { MonthCategoryChart } from "@/components/reports/month-category-chart";
import { computeSavingsRateBadge } from "@/components/reports/savings-rate";
import { YearReportView } from "@/components/reports/year-report-view";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { MoneyAmount } from "@/components/ui/money-amount";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton, SkeletonChart, SkeletonKpiGrid } from "@/components/ui/skeleton";
import { StatusBanner, type StatusBannerTone } from "@/components/ui/status-banner";
import {
  ReportDrilldown,
  ReportIncludedLineItems,
  ReportSliceControl,
  ReportSliceKpiCard,
} from "@/features/reporting/report-drilldown";
import {
  ReportToolbar,
  type ReportsView,
} from "@/features/reporting/report-toolbar";
import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import {
  getMonthlyReport,
  getLatestFinancialActivityMonth,
  getRollingTwelveReport,
  getYearReport,
  getYearToDateReport,
  normalizeMonthInput,
  normalizeReportingModeInput,
  type MonthCompletenessStatus,
} from "@/features/reporting/monthly-report";
import {
  formatReportMoney,
  formatReportMonthLabel,
  getMonthCompletenessProgressCopy,
} from "@/features/reporting/presentation";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";


type ReportsPageProps = {
  searchParams: Promise<{
    month?: string | string[];
    mode?: string | string[];
    view?: string | string[];
    kind?: string | string[];
    member?: string | string[];
    category?: string | string[];
  }>;
};

const COMPLETENESS_BANNER_TONE: Record<MonthCompletenessStatus, StatusBannerTone> = {
  complete: "positive",
  in_progress: "warning",
  empty: "info",
};

const CHART_CATEGORY_LIMIT = 8;

function formatItemCount(count: number) {
  return `${count} item${count === 1 ? "" : "s"}`;
}

async function ReportsData({ searchParams }: ReportsPageProps) {
  const params = await searchParams;
  const month = typeof params.month === "string" ? params.month : undefined;
  const mode = typeof params.mode === "string" ? params.mode : undefined;
  const view: ReportsView = params.view === "year" ? "year" : "month";
  const selectedMonth = month
    ? normalizeMonthInput(month)
    : await withCurrentWorkspaceDb((context, db) =>
        getLatestFinancialActivityMonth(context, db),
      );
  const reportingMode = normalizeReportingModeInput(mode);

  if (view === "year") {
    const yearReport = await withCurrentWorkspaceDb((context, db) =>
      getYearReport(context, {
        throughMonth: selectedMonth,
        mode: reportingMode,
      }, db),
    );

    return (
      <YearReportView
        report={yearReport}
        selectedMonth={selectedMonth}
        reportingMode={reportingMode}
      />
    );
  }

  const [report, yearToDate, rollingTwelve] = await withCurrentWorkspaceDb(
    (context, db) =>
      Promise.all([
        getMonthlyReport(context, { month: selectedMonth, mode: reportingMode }, db),
        getYearToDateReport(context, {
          throughMonth: selectedMonth,
          mode: reportingMode,
        }, db),
        getRollingTwelveReport(context, {
          throughMonth: selectedMonth,
          mode: reportingMode,
        }, db),
      ]),
  );
  const completeness = report.completeness;
  const fxLineItemCount = report.lineItems.filter((item) => {
    if (!item.fxDetails) {
      return false;
    }

    return getCurrencyNormalizationDisplayState({
      ...item.fxDetails,
      workspaceCurrency: item.workspaceCurrency,
    }).label;
  }).length;
  const placeholderFxLineItemCount = Math.max(
    report.lineItems.filter((item) => {
      if (!item.fxDetails) {
        return false;
      }

      return getCurrencyNormalizationDisplayState({
        ...item.fxDetails,
        workspaceCurrency: item.workspaceCurrency,
      }).usesPlaceholderRate;
    }).length,
    completeness.placeholderFxTransactionCount ?? 0,
  );
  const reportMonthLabel = formatReportMonthLabel(report.summary.selectedMonth);
  const currency = report.summary.workspaceCurrency;
  const scopeSlice = (scope: { scope: "personal" | "shared"; memberId: string | null }, categoryId?: string) => ({
    kind: scope.scope,
    memberId: scope.scope === "personal" ? scope.memberId ?? "unassigned" : undefined,
    categoryId,
  });
  const chartRows = report.categoryScopeBreakdown.slice(0, CHART_CATEGORY_LIMIT).map((item) => ({
    categoryKey: item.categoryId ?? "uncategorized",
    category: item.category,
    totalLabel: formatReportMoney(item.expenseTotal, currency),
    selectable: item.itemCount > 0,
    amounts: item.amounts.map((amount, index) => ({
      scopeKey: report.spendingScopes[index].key,
      value: amount.amount,
      label: formatReportMoney(amount.amount, currency),
    })),
  }));

  return (
    <ReportDrilldown report={report}>
        <ReportToolbar
          view="month"
          month={report.summary.selectedMonth}
          mode={report.summary.reportingMode}
        >
          <h2 id="report-summary" tabIndex={-1} className="scroll-mt-6 text-xl font-semibold tracking-[-0.02em] text-primary outline-none">{reportMonthLabel}</h2>
          <p className="text-sm text-muted">
            {report.summary.reportingMode === "allocated_period"
              ? "Expenses are spread across the months they cover."
              : "Each transaction counts in the month it was paid."}
          </p>
        </ReportToolbar>

        <StatusBanner
          tone={COMPLETENESS_BANNER_TONE[completeness.status]}
          title={completeness.status === "empty"
            ? `${reportMonthLabel} is empty.`
            : completeness.status === "in_progress"
              ? `${reportMonthLabel} is in progress.`
              : `${reportMonthLabel} is complete.`}
        >
          <div className="space-y-1">
            <p>
              {getMonthCompletenessProgressCopy(completeness)}
              {report.summary.reportingMode === "allocated_period" ? " Completion is still measured from transactions dated in the source month." : null}
            </p>
            {completeness.pendingFx?.length ? <p>{describePendingFx(completeness.pendingFx)}</p> : null}
            {(completeness.pendingOutflowTotal ?? 0) > 0 ? <p>Unreviewed account outflows: <MoneyAmount formatted={formatReportMoney(completeness.pendingOutflowTotal ?? 0, currency)} className="text-current" />. These still need classification before they can count as spending or be assigned to a person.</p> : null}
            {(completeness.unresolvedAttributionCount ?? 0) > 0 ? <p>{completeness.unresolvedAttributionCount} classified transactions still need payer or income-recipient confirmation. Spending totals include classified expenses; member attribution is incomplete. <Link className="font-medium underline underline-offset-2" href={`/transactions/all?month=${report.summary.selectedMonth.slice(0, 7)}`}>Confirm people in History</Link></p> : null}
          </div>
        </StatusBanner>

        <section aria-label="Month totals" className="space-y-4">
          {completeness.status === "in_progress" ? (
            <Badge tone="warning" size="sm">Based on reviewed transactions</Badge>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <ReportSliceKpiCard slice={{ kind: "income" }} selectable={report.summary.incomeTotal !== 0}
              tier="primary" label="Income" amount={report.summary.incomeTotal} currency={currency} icon={<ArrowDownLeft />} />
            <ReportSliceKpiCard slice={{ kind: "expense" }} selectable={report.summary.expenseTotal !== 0}
              tier="primary" label="Total spent" amount={report.summary.expenseTotal} currency={currency} icon={<ArrowUpRight />} />
            <KpiCard tier="primary" label="Saved" amount={report.summary.savingsTotal} currency={currency}
              moneyTone="auto" signDisplay="exceptZero" icon={<PiggyBank />}
              badge={computeSavingsRateBadge(report.summary.incomeTotal, report.summary.savingsTotal)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <KpiCard label="Imported items included" value={report.summary.importedTransactionCount} />
            <KpiCard label="Manual or recurring entries included" value={report.summary.manualEntryCount} />
          </div>
        </section>

        <section aria-labelledby="report-scopes-heading" className="space-y-4">
          <div className="space-y-0.5">
            <h2 id="report-scopes-heading" className="text-lg font-semibold tracking-[-0.02em] text-primary">Spending by scope</h2>
            <p className="text-sm text-muted">Personal and shared spending reconcile to Total spent.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {report.spendingScopes.map((scope) => (
              <ReportSliceKpiCard key={scope.key} slice={scopeSlice(scope)} selectable={scope.itemCount > 0}
                label={`${scope.label} · ${formatItemCount(scope.itemCount)}`} amount={scope.expenseTotal} currency={currency} />
            ))}
          </div>
        </section>

        <Card aria-labelledby="report-categories-heading" className="space-y-5">
          <CardHeader className="flex-col gap-1">
            <CardTitle id="report-categories-heading">Categories by spending scope</CardTitle>
            <CardDescription>
              See which categories explain each spending bucket.
              {report.categoryScopeBreakdown.length > CHART_CATEGORY_LIMIT ? ` The chart shows the top ${CHART_CATEGORY_LIMIT}; the table lists all ${report.categoryScopeBreakdown.length}.` : ""}
            </CardDescription>
          </CardHeader>
          {report.categoryScopeBreakdown.length === 0 ? (
            <EmptyState variant="plain" headingLevel="h3" className="py-8" icon={<PieChart />}
              title="No spending categories yet" description="No reportable spending exists for this month yet." />
          ) : (
            <>
              <MonthCategoryChart
                scopes={report.spendingScopes.map((scope) => ({ key: scope.key, label: scope.label, scope: scope.scope }))}
                rows={chartRows}
              />
              <DataTable className="scope-matrix-table hidden sm:block" minWidthClassName="min-w-[36rem]" ariaLabel="Categories by spending scope">
                <DataTableHeader>
                  <tr>
                    <DataTableHead>Category</DataTableHead>
                    {report.spendingScopes.map((scope) => (
                      <DataTableHead key={scope.key} numeric><span dir="auto">{scope.label}</span></DataTableHead>
                    ))}
                    <DataTableHead numeric>Total</DataTableHead>
                  </tr>
                </DataTableHeader>
                <DataTableBody>
                  {report.categoryScopeBreakdown.map((item) => {
                    const categoryId = item.categoryId ?? "uncategorized";
                    return (
                      <DataTableRow key={categoryId}>
                        <DataTableCell className="py-1.5">
                          <ReportSliceControl slice={{ kind: "expense", categoryId }} selectable={item.itemCount > 0}>
                            <span dir="auto" className="font-medium">{item.category}</span>
                          </ReportSliceControl>
                        </DataTableCell>
                        {item.amounts.map((amount, index) => (
                          <DataTableCell key={report.spendingScopes[index].key} numeric className="py-1.5">
                            <ReportSliceControl slice={scopeSlice(amount, categoryId)} selectable={amount.itemCount > 0}
                              label={`${item.category} · ${report.spendingScopes[index].label}`}>
                              <MoneyAmount formatted={formatReportMoney(amount.amount, currency)} />
                            </ReportSliceControl>
                          </DataTableCell>
                        ))}
                        <DataTableCell numeric className="py-1.5">
                          <ReportSliceControl slice={{ kind: "expense", categoryId }} selectable={item.itemCount > 0}
                            label={`${item.category} total`}>
                            <MoneyAmount formatted={formatReportMoney(item.expenseTotal, currency)} className="font-semibold" />
                          </ReportSliceControl>
                        </DataTableCell>
                      </DataTableRow>
                    );
                  })}
                </DataTableBody>
              </DataTable>
              <div className="scope-category-cards grid gap-3 sm:hidden">
                {report.categoryScopeBreakdown.map((item) => {
                  const categoryId = item.categoryId ?? "uncategorized";
                  return (
                    <article className="rounded-xl border border-default bg-surface p-3" key={categoryId}>
                      <h3 className="mb-2 text-sm font-semibold text-primary">
                        <ReportSliceControl slice={{ kind: "expense", categoryId }} selectable={item.itemCount > 0} className="min-h-11">
                          <span dir="auto">{item.category}</span>
                        </ReportSliceControl>
                      </h3>
                      <dl className="grid gap-1 text-sm">
                        {item.amounts.map((amount, index) => (
                          <div key={report.spendingScopes[index].key} className="flex items-center justify-between gap-3">
                            <dt dir="auto" className="text-muted">{report.spendingScopes[index].label}</dt>
                            <dd>
                              <ReportSliceControl slice={scopeSlice(amount, categoryId)} selectable={amount.itemCount > 0}
                                label={`${item.category} · ${report.spendingScopes[index].label}`} className="min-h-11">
                                <MoneyAmount formatted={formatReportMoney(amount.amount, currency)} />
                              </ReportSliceControl>
                            </dd>
                          </div>
                        ))}
                        <div className="flex items-center justify-between gap-3 border-t border-default pt-1 font-semibold">
                          <dt>Total</dt>
                          <dd>
                            <ReportSliceControl slice={{ kind: "expense", categoryId }} selectable={item.itemCount > 0}
                              label={`${item.category} total`} className="min-h-11">
                              <MoneyAmount formatted={formatReportMoney(item.expenseTotal, currency)} />
                            </ReportSliceControl>
                          </dd>
                        </div>
                      </dl>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </Card>

        {report.memberIncome.length > 0 ? (
          <section aria-labelledby="report-income-heading" className="space-y-4">
            <div className="space-y-0.5">
              <h2 id="report-income-heading" className="text-lg font-semibold tracking-[-0.02em] text-primary">Income attribution</h2>
              <p className="text-sm text-muted">Income stays separate from spending-scope totals.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {report.memberIncome.map((income) => (
                <ReportSliceKpiCard key={income.memberId ?? "unassigned"}
                  slice={{ kind: "income", memberId: income.memberId ?? "unassigned" }} selectable={income.itemCount > 0}
                  label={`${income.memberName} · ${formatItemCount(income.itemCount)}`} amount={income.incomeTotal} currency={currency} />
              ))}
            </div>
          </section>
        ) : null}

        <ReportIncludedLineItems />

        <AdvancedMonthlyReporting
          report={report}
          yearToDate={yearToDate}
          rollingTwelve={rollingTwelve}
          fxLineItemCount={fxLineItemCount}
          placeholderFxLineItemCount={placeholderFxLineItemCount}
        />
    </ReportDrilldown>
  );
}

function ReportsContentFallback() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only" role="status">Loading household report…</span>
      <div className="rounded-xl border border-default bg-surface p-5 shadow-card" aria-hidden="true">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-9 w-36 rounded-lg" />
          <Skeleton className="h-9 w-56 rounded-lg" />
        </div>
        <Skeleton className="mt-4 h-6 w-40" />
        <Skeleton className="mt-2 h-3.5 w-64 max-w-full" />
      </div>
      <SkeletonKpiGrid count={3} className="lg:grid-cols-3" />
      <SkeletonChart heightClass="h-72" />
    </div>
  );
}

export default function ReportsPage({ searchParams }: ReportsPageProps) {
  return (
    <main>
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          testId="reports-shell"
          eyebrow="Reports"
          title="Understand your household money"
          description="See this month clearly, then compare it with the longer-term trend."
        />
        <Suspense fallback={<ReportsContentFallback />}>
          <ReportsData searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
