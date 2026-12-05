import { PeriodSummarySection } from "@/components/reports/period-summary-section";
import type {
  MonthlyReportData,
  RollingTwelveReportData,
  YearToDateReportData,
} from "@/features/reporting/monthly-report";
import { formatReportMonthLabel, formatReportingModeLabel } from "@/features/reporting/presentation";

export function AdvancedMonthlyReporting({
  report,
  yearToDate,
  rollingTwelve,
  fxLineItemCount,
  placeholderFxLineItemCount,
}: {
  report: MonthlyReportData;
  yearToDate: YearToDateReportData;
  rollingTwelve: RollingTwelveReportData;
  fxLineItemCount: number;
  placeholderFxLineItemCount: number;
}) {
  return (
    <details className="card disclosure">
      <summary>Advanced reporting and FX</summary>
      <div className="stack">
        {placeholderFxLineItemCount > 0 ? (
          <section className="card">
            <div>
              <h2>FX transparency</h2>
              <p className="muted-text">
                {`${placeholderFxLineItemCount} imported line item${placeholderFxLineItemCount === 1 ? "" : "s"} in ${formatReportMonthLabel(report.summary.selectedMonth)} are flagged Placeholder FX. They are excluded from ${report.summary.workspaceCurrency} totals until a monthly rate exists.`}
              </p>
            </div>
          </section>
        ) : fxLineItemCount > 0 ? (
          <section className="card">
            <div>
              <h2>FX transparency</h2>
              <p className="muted-text">
                {`${fxLineItemCount} imported line item${fxLineItemCount === 1 ? "" : "s"} in ${formatReportMonthLabel(report.summary.selectedMonth)} came from foreign-currency activity. ILS charges and monthly-average conversions are included in totals.`}
              </p>
            </div>
          </section>
        ) : null}

        <PeriodSummarySection
          title="Year to date"
          description={`January through ${formatReportMonthLabel(yearToDate.summary.selectedMonth)} in ${formatReportingModeLabel(yearToDate.summary.reportingMode).toLowerCase()} mode.`}
          summary={yearToDate.summary}
          months={yearToDate.months}
        />

        <PeriodSummarySection
          title="Rolling 12 months"
          description={`Twelve months ending in ${formatReportMonthLabel(rollingTwelve.summary.selectedMonth)} in ${formatReportingModeLabel(rollingTwelve.summary.reportingMode).toLowerCase()} mode.`}
          summary={rollingTwelve.summary}
          months={rollingTwelve.months}
        />
      </div>
    </details>
  );
}
