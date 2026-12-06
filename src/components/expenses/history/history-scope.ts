import {
  historyMonthIsUnscoped,
  isHistoryAccountAll,
} from "@/features/expenses/history-query";
import { formatYearMonthLabel } from "@/lib/dates/months";

export function historyScopeLabel(scopeMonth: string) {
  return historyMonthIsUnscoped(scopeMonth) ? "all months" : formatYearMonthLabel(scopeMonth);
}

export function historyReportsHref(monthFilter: string) {
  return historyMonthIsUnscoped(monthFilter)
    ? "/reports"
    : `/reports?month=${monthFilter}&mode=payment_date`;
}

export function historyReviewHref(monthFilter: string, accountFilter: string) {
  const params = new URLSearchParams();
  if (!historyMonthIsUnscoped(monthFilter)) params.set("month", monthFilter);
  if (!isHistoryAccountAll(accountFilter)) params.set("account", accountFilter);
  const search = params.toString();
  return search ? `/transactions/review?${search}` : "/transactions/review";
}
