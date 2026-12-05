import type { MonthlyReportData } from "@/features/reporting/monthly-report";
import { formatReportMoney } from "@/features/reporting/presentation";
import { reportCategoryKey } from "@/features/reporting/report-values";
import type { MonthCategoryChartRow } from "./month-category-chart-data";

export const CHART_CATEGORY_LIMIT = 8;

export function buildMonthCategoryChartRows(
  report: Pick<MonthlyReportData, "categoryScopeBreakdown" | "spendingScopes">,
  currency: string,
): MonthCategoryChartRow[] {
  return report.categoryScopeBreakdown.slice(0, CHART_CATEGORY_LIMIT).map((item) => ({
    rowKey: reportCategoryKey(item.categoryId, item.category),
    categoryId: item.categoryId ?? "uncategorized",
    category: item.category,
    totalLabel: formatReportMoney(item.expenseTotal, currency),
    selectable: item.itemCount > 0,
    amounts: item.amounts.map((amount, index) => ({
      scopeKey: report.spendingScopes[index].key,
      value: amount.amount,
      label: formatReportMoney(amount.amount, currency),
    })),
  }));
}
