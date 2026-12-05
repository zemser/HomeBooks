import { ChevronDown } from "lucide-react";

import { PeriodSummarySection } from "@/components/reports/period-summary-section";
import { StatusBanner } from "@/components/ui/status-banner";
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
    <details className="group rounded-xl border border-default bg-surface shadow-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-4 text-sm font-semibold text-primary outline-none hover:bg-subtle/60 focus-visible:ring-2 focus-visible:ring-accent-primary/40 [&::-webkit-details-marker]:hidden">
        <span>Advanced reporting and FX</span>
        <ChevronDown className="h-4 w-4 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <div className="space-y-8 border-t border-default px-5 py-5">
        {placeholderFxLineItemCount > 0 ? (
          <StatusBanner tone="warning" title="FX transparency">
            {`${placeholderFxLineItemCount} imported line item${placeholderFxLineItemCount === 1 ? "" : "s"} in ${formatReportMonthLabel(report.summary.selectedMonth)} are flagged Placeholder FX. They are excluded from ${report.summary.workspaceCurrency} totals until a monthly rate exists.`}
          </StatusBanner>
        ) : fxLineItemCount > 0 ? (
          <StatusBanner tone="info" title="FX transparency">
            {`${fxLineItemCount} imported line item${fxLineItemCount === 1 ? "" : "s"} in ${formatReportMonthLabel(report.summary.selectedMonth)} came from foreign-currency activity. ILS charges and monthly-average conversions are included in totals.`}
          </StatusBanner>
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
