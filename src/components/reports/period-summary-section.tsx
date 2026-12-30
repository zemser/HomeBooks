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
import type {
  ReportingMonthBucket,
  ReportingPeriodSummary,
} from "@/features/reporting/monthly-report";
import { describePendingFx } from "@/features/reporting/pending-fx";
import {
  computeSavingsRateBadge,
  formatReportMoney,
  formatReportMonthLabel,
  getPendingFxMonthNote,
} from "@/features/reporting/presentation";

export function PeriodSummarySection({
  title,
  description,
  summary,
  months,
}: {
  title: string;
  description: string;
  summary: ReportingPeriodSummary;
  months: ReportingMonthBucket[];
}) {
  const headingId = `period-summary-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const currency = summary.workspaceCurrency;
  const pendingFxMonthNote = getPendingFxMonthNote(summary.reportingMode);

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="space-y-1">
        <h3 id={headingId} className="text-base font-semibold tracking-[-0.015em] text-primary">{title}</h3>
        <p className="text-sm text-muted">{description}</p>
      </div>
      {summary.pendingFx?.length ? (
        <StatusBanner tone="warning" title="Pending currency conversion">
          {describePendingFx(summary.pendingFx)}
          {pendingFxMonthNote ? <p>{pendingFxMonthNote}</p> : null}
        </StatusBanner>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard tier="primary" label="Total income" amount={summary.incomeTotal} currency={currency} />
        <KpiCard tier="primary" label="Total expenses" amount={summary.expenseTotal} currency={currency} />
        <KpiCard
          tier="primary"
          label="Total savings"
          amount={summary.savingsTotal}
          currency={currency}
          moneyTone="auto"
          badge={computeSavingsRateBadge(summary.incomeTotal, summary.savingsTotal)}
        />
        <KpiCard label="Average monthly income" amount={summary.averageMonthlyIncome} currency={currency} />
        <KpiCard label="Average monthly expenses" amount={summary.averageMonthlyExpense} currency={currency} />
        <KpiCard label="Average monthly savings" amount={summary.averageMonthlySavings} currency={currency} moneyTone="auto" />
      </div>

      <DataTable minWidthClassName="min-w-[40rem]" ariaLabel={`${title} by month`}>
        <DataTableHeader>
          <tr>
            <DataTableHead>Month</DataTableHead>
            <DataTableHead numeric>Income</DataTableHead>
            <DataTableHead numeric>Expenses</DataTableHead>
            <DataTableHead numeric>Savings</DataTableHead>
            <DataTableHead numeric>Imported</DataTableHead>
            <DataTableHead numeric>Manual</DataTableHead>
            <DataTableHead numeric>Items</DataTableHead>
          </tr>
        </DataTableHeader>
        <DataTableBody>
          {months.map((month) => (
            <DataTableRow key={month.month}>
              <DataTableCell className="whitespace-nowrap">
                {formatReportMonthLabel(month.month)}
                {month.pendingFx?.length ? <div className="mt-1 whitespace-normal text-xs text-status-warning">{describePendingFx(month.pendingFx)}</div> : null}
              </DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap"><MoneyAmount formatted={formatReportMoney(month.incomeTotal, currency)} /></DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap"><MoneyAmount formatted={formatReportMoney(month.expenseTotal, currency)} /></DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap">
                <MoneyAmount formatted={formatReportMoney(month.savingsTotal, currency)} tone={month.savingsTotal < 0 ? "negative" : "neutral"} />
              </DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap">{month.importedTransactionCount}</DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap">{month.manualEntryCount}</DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap">{month.itemCount}</DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>
    </section>
  );
}
