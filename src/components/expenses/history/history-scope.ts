import { historyMonthIsUnscoped } from "@/features/expenses/history-query";
import { formatYearMonthLabel } from "@/lib/dates/months";

export function historyScopeLabel(scopeMonth: string) {
  return historyMonthIsUnscoped(scopeMonth) ? "all months" : formatYearMonthLabel(scopeMonth);
}
