import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, PiggyBank } from "lucide-react";

import { YearTrendChart, type YearTrendPoint } from "@/components/reports/year-trend-chart";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { KpiCard } from "@/components/ui/kpi-card";
import { MoneyAmount } from "@/components/ui/money-amount";
import { StatusBanner } from "@/components/ui/status-banner";
import { buildReportsHref } from "@/features/reporting/line-item-slice";
import type { ReportingViewMode, YearReportData } from "@/features/reporting/monthly-report";
import { describePendingFx } from "@/features/reporting/pending-fx";
import {
  computeSavingsRateBadge,
  formatReportMoney,
  formatReportMonthLabel,
  getMonthCompletenessPresentation,
  getPendingFxMonthNote,
  SPLIT_BILL_SERVICE_MONTH_NOTE,
} from "@/features/reporting/presentation";
import { ReportDownloadMenu, ReportToolbar } from "@/features/reporting/report-toolbar";
import { REPORT_VIEW_CLASS } from "@/features/reporting/report-view-class";

const STATUS_BADGE_TONE: Record<"success" | "warning" | "neutral", BadgeTone> = {
  success: "positive",
  warning: "warning",
  neutral: "neutral",
};

const shortMonthFormat = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });

function buildYearExportHref(
  kind: "year_summary" | "category_detail" | "workbook",
  month: string,
  mode: ReportingViewMode,
) {
  const params = new URLSearchParams({
    kind,
    month: month.slice(0, 7),
    mode,
  });
  return `/api/reports/export?${params.toString()}`;
}

function buildYearTrendPoints(report: YearReportData, reportingMode: ReportingViewMode): YearTrendPoint[] {
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${report.year}-${String(index + 1).padStart(2, "0")}-01`;
    const summary = report.months.find((item) => item.month.slice(0, 7) === month.slice(0, 7));
    const currency = report.workspaceCurrency;
    return {
      month,
      shortLabel: shortMonthFormat.format(new Date(`${month}T00:00:00.000Z`)),
      longLabel: formatReportMonthLabel(month),
      href: summary ? buildReportsHref("month", month, reportingMode) : null,
      income: summary?.incomeTotal ?? null,
      expense: summary?.expenseTotal ?? null,
      savings: summary?.savingsTotal ?? null,
      incomeLabel: summary ? formatReportMoney(summary.incomeTotal, currency) : null,
      expenseLabel: summary ? formatReportMoney(summary.expenseTotal, currency) : null,
      savingsLabel: summary ? formatReportMoney(summary.savingsTotal, currency) : null,
    };
  });
}

function SectionHeading({ id, title, description }: { id: string; title: string; description: string }) {
  return (
    <div className="space-y-0.5">
      <h2 id={id} className="text-lg font-semibold tracking-[-0.02em] text-primary">{title}</h2>
      <p className="text-sm text-muted">{description}</p>
    </div>
  );
}

export function YearReportView({
  report,
  selectedMonth,
  reportingMode,
}: {
  report: YearReportData;
  selectedMonth: string;
  reportingMode: ReportingViewMode;
}) {
  const currency = report.workspaceCurrency;
  const pendingFxMonthNote = getPendingFxMonthNote(reportingMode);

  return (
    <div className={REPORT_VIEW_CLASS} data-testid="reports-content">
      <ReportToolbar
        view="year"
        month={selectedMonth}
        mode={reportingMode}
        actions={
          <ReportDownloadMenu
            items={[
              { label: "Year summary (CSV)", href: buildYearExportHref("year_summary", selectedMonth, reportingMode) },
              { label: "Category detail (CSV)", href: buildYearExportHref("category_detail", selectedMonth, reportingMode) },
              { label: "Excel workbook", href: buildYearExportHref("workbook", selectedMonth, reportingMode) },
            ]}
          />
        }
      >
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-primary">{report.year} overview</h2>
        <p className="text-sm text-muted">
          {report.months.length < 12
            ? `January through ${formatReportMonthLabel(report.months[report.months.length - 1]?.month ?? selectedMonth)}. `
            : ""}
          Compare income, spending scopes, and savings month by month.
          {reportingMode === "allocated_period"
            ? ` ${SPLIT_BILL_SERVICE_MONTH_NOTE} Completion status still follows each source transaction month.`
            : ""}
        </p>
      </ReportToolbar>

      <section aria-labelledby="year-totals-heading" className="space-y-4">
        <SectionHeading id="year-totals-heading" title="Year totals" description="Displayed months reconcile exactly to these totals." />
        {report.totals.pendingFx.length > 0 ? (
          <StatusBanner tone="warning" title="Pending currency conversion">
            {describePendingFx(report.totals.pendingFx)}
            {pendingFxMonthNote ? <p>{pendingFxMonthNote}</p> : null}
          </StatusBanner>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-3">
          <KpiCard tier="primary" label="Total income" amount={report.totals.incomeTotal} currency={currency} icon={<ArrowDownLeft />} />
          <KpiCard tier="primary" label="Total spent" amount={report.totals.expenseTotal} currency={currency} icon={<ArrowUpRight />} />
          <KpiCard
            tier="primary"
            label="Total saved"
            amount={report.totals.savingsTotal}
            currency={currency}
            moneyTone="auto"
            signDisplay="exceptZero"
            icon={<PiggyBank />}
            badge={computeSavingsRateBadge(report.totals.incomeTotal, report.totals.savingsTotal)}
          />
        </div>
        {report.totals.scopes.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {report.totals.scopes.map((scope) => (
              <KpiCard key={scope.key} label={scope.label} amount={scope.expenseTotal} currency={currency} />
            ))}
          </div>
        ) : null}
      </section>

      <Card aria-labelledby="year-trend-heading">
        <CardHeader className="mb-4 flex-col gap-1">
          <CardTitle id="year-trend-heading">Income, spending, and savings by month</CardTitle>
          <CardDescription>Select a month in the chart or the table to open its report.</CardDescription>
        </CardHeader>
        <YearTrendChart year={report.year} points={buildYearTrendPoints(report, reportingMode)} />
      </Card>

      <section aria-labelledby="year-averages-heading" className="space-y-4">
        <SectionHeading id="year-averages-heading" title="Monthly averages" description="Empty months inside the displayed range count as zero." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard label="Average income" amount={report.averages.monthlyIncome} currency={currency} />
          <KpiCard label="Average spent" amount={report.averages.monthlyExpense} currency={currency} />
          <KpiCard label="Average saved" amount={report.averages.monthlySavings} currency={currency} moneyTone="auto" />
          {report.averages.scopes.map((scope) => (
            <KpiCard key={scope.key} label={`Average ${scope.label.toLocaleLowerCase()}`} amount={scope.expenseTotal} currency={currency} />
          ))}
        </div>
      </section>

      <section aria-labelledby="year-months-heading" className="space-y-4">
        <SectionHeading id="year-months-heading" title="Months" description="Select a month to inspect its categories and transactions." />
        <DataTable minWidthClassName="min-w-[44rem]" ariaLabel={`${report.year} by month`}>
          <DataTableHeader>
            <tr>
              <DataTableHead>Month</DataTableHead>
              <DataTableHead>Status</DataTableHead>
              <DataTableHead numeric>Income</DataTableHead>
              {report.totals.scopes.map((scope) => (
                <DataTableHead key={scope.key} numeric><span dir="auto">{scope.label}</span></DataTableHead>
              ))}
              <DataTableHead numeric>Total spent</DataTableHead>
              <DataTableHead numeric>Saved</DataTableHead>
            </tr>
          </DataTableHeader>
          <DataTableBody>
            {report.months.map((month) => {
              const statusPresentation = getMonthCompletenessPresentation(month.status);

              return <DataTableRow key={month.month} interactive>
                <DataTableCell className="whitespace-nowrap">
                  <Link
                    className="font-medium text-accent-text underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 rounded-sm"
                    href={buildReportsHref("month", month.month, reportingMode)}
                  >
                    {formatReportMonthLabel(month.month)}
                  </Link>
                </DataTableCell>
                <DataTableCell>
                  <Badge size="sm" tone={STATUS_BADGE_TONE[statusPresentation.tone]}>
                    {statusPresentation.label}
                  </Badge>
                  {month.pendingFx?.length ? <div className="mt-1 text-xs text-status-warning">{describePendingFx(month.pendingFx)}</div> : null}
                  {month.totalTransactionCount > 0 ? (
                    <div className="mt-1 text-xs text-muted tabular-nums-lining">
                      {month.reviewedTransactionCount}/{month.totalTransactionCount} reviewed
                    </div>
                  ) : null}
                </DataTableCell>
                <DataTableCell numeric className="whitespace-nowrap"><MoneyAmount formatted={formatReportMoney(month.incomeTotal, currency)} /></DataTableCell>
                {month.scopes.map((scope) => (
                  <DataTableCell key={scope.key} numeric className="whitespace-nowrap">
                    <MoneyAmount formatted={formatReportMoney(scope.expenseTotal, currency)} />
                  </DataTableCell>
                ))}
                <DataTableCell numeric className="whitespace-nowrap"><MoneyAmount formatted={formatReportMoney(month.expenseTotal, currency)} /></DataTableCell>
                <DataTableCell numeric className="whitespace-nowrap">
                  <MoneyAmount formatted={formatReportMoney(month.savingsTotal, currency)} tone={month.savingsTotal < 0 ? "negative" : "neutral"} />
                </DataTableCell>
              </DataTableRow>
            })}
          </DataTableBody>
        </DataTable>
      </section>
    </div>
  );
}
