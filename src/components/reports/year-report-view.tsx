import Link from "next/link";

import { buildReportsHref } from "@/features/reporting/line-item-slice";
import type { ReportingViewMode, YearReportData } from "@/features/reporting/monthly-report";
import { describePendingFx } from "@/features/reporting/pending-fx";
import {
  formatReportMoney,
  formatReportMonthLabel,
  getMonthCompletenessPresentation,
} from "@/features/reporting/presentation";
import { ReportDownloadMenu, ReportToolbar } from "@/features/reporting/report-toolbar";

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

export function YearReportView({
  report,
  selectedMonth,
  reportingMode,
}: {
  report: YearReportData;
  selectedMonth: string;
  reportingMode: ReportingViewMode;
}) {
  return (
    <div className="stack report-view" data-testid="reports-content">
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
        <h2>{report.year} overview</h2>
        <p className="muted-text">
          {report.months.length < 12
            ? `January through ${formatReportMonthLabel(report.months[report.months.length - 1]?.month ?? selectedMonth)}. `
            : ""}
          Compare income, spending scopes, and savings month by month.
          {reportingMode === "allocated_period"
            ? " Completion status still follows each source transaction month."
            : ""}
        </p>
      </ReportToolbar>

      <section className="card stack compact">
        <div>
          <h2>Year totals</h2>
          {report.totals.pendingFx.length > 0 && <p>{describePendingFx(report.totals.pendingFx)}</p>}
          <p className="muted-text">Displayed months reconcile exactly to these totals.</p>
        </div>
        <div className="summary-strip">
          <div>
            <strong>{formatReportMoney(report.totals.incomeTotal, report.workspaceCurrency)}</strong>
            <span>Total income</span>
          </div>
          <div>
            <strong>{formatReportMoney(report.totals.expenseTotal, report.workspaceCurrency)}</strong>
            <span>Total spent</span>
          </div>
          <div>
            <strong>{formatReportMoney(report.totals.savingsTotal, report.workspaceCurrency)}</strong>
            <span>Total saved</span>
          </div>
          {report.totals.scopes.map((scope) => (
            <div key={scope.key}>
              <strong>{formatReportMoney(scope.expenseTotal, report.workspaceCurrency)}</strong>
              <span>{scope.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card stack compact">
        <div>
          <h2>Monthly averages</h2>
          <p className="muted-text">Empty months inside the displayed range count as zero.</p>
        </div>
        <div className="summary-strip">
          <div>
            <strong>{formatReportMoney(report.averages.monthlyIncome, report.workspaceCurrency)}</strong>
            <span>Average income</span>
          </div>
          <div>
            <strong>{formatReportMoney(report.averages.monthlyExpense, report.workspaceCurrency)}</strong>
            <span>Average spent</span>
          </div>
          <div>
            <strong>{formatReportMoney(report.averages.monthlySavings, report.workspaceCurrency)}</strong>
            <span>Average saved</span>
          </div>
          {report.averages.scopes.map((scope) => (
            <div key={scope.key}>
              <strong>{formatReportMoney(scope.expenseTotal, report.workspaceCurrency)}</strong>
              <span>Average {scope.label.toLocaleLowerCase()}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card stack compact">
        <div>
          <h2>Months</h2>
          <p className="muted-text">Select a month to inspect its categories and transactions.</p>
        </div>
        <div className="table-wrap">
          <table className="data-table year-report-table">
            <thead>
              <tr>
                <th>Month</th>
                <th>Status</th>
                <th>Income</th>
                {report.totals.scopes.map((scope) => (
                  <th key={scope.key}>{scope.label}</th>
                ))}
                <th>Total spent</th>
                <th>Saved</th>
              </tr>
            </thead>
            <tbody>
              {report.months.map((month) => {
                const statusPresentation = getMonthCompletenessPresentation(month.status);

                return <tr key={month.month}>
                  <td>
                    <Link
                      className="link-button"
                      href={buildReportsHref("month", month.month, reportingMode)}
                    >
                      {formatReportMonthLabel(month.month)}
                    </Link>
                  </td>
                  <td>
                    <span className={`badge badge-${statusPresentation.tone}`}>
                      {statusPresentation.label}
                    </span>
                    {month.pendingFx?.length ? <div className="table-note">{describePendingFx(month.pendingFx)}</div> : null}
                    {month.totalTransactionCount > 0 ? (
                      <div className="table-note">
                        {month.reviewedTransactionCount}/{month.totalTransactionCount} reviewed
                      </div>
                    ) : null}
                  </td>
                  <td>{formatReportMoney(month.incomeTotal, report.workspaceCurrency)}</td>
                  {month.scopes.map((scope) => (
                    <td key={scope.key}>
                      {formatReportMoney(scope.expenseTotal, report.workspaceCurrency)}
                    </td>
                  ))}
                  <td>{formatReportMoney(month.expenseTotal, report.workspaceCurrency)}</td>
                  <td>{formatReportMoney(month.savingsTotal, report.workspaceCurrency)}</td>
                </tr>
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
