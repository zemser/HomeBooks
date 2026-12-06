"use client";

import { MonthStepper } from "@/components/ui/month-stepper";
import {
  HISTORY_MONTH_ALL,
  historyMonthIsUnscoped,
} from "@/features/expenses/history-query";
import { earliestYearMonth, latestNavigableYearMonth } from "@/lib/dates/months";

export function HistoryMonthStepper({
  month,
  defaultMonth,
  months,
  onChange,
}: {
  month: string;
  defaultMonth: string;
  months: string[];
  onChange: (month: string) => void;
}) {
  return (
    <MonthStepper
      label="Month"
      pickerLabel="Jump to month"
      value={historyMonthIsUnscoped(month) ? "" : month}
      min={earliestYearMonth(months) ?? (historyMonthIsUnscoped(month) ? undefined : month)}
      max={latestNavigableYearMonth(defaultMonth)}
      allowAll
      returnToLatest={{ label: "Latest month", month: defaultMonth }}
      onChange={(next) => onChange(next === "" ? HISTORY_MONTH_ALL : next)}
    />
  );
}
