import type { BadgeTone } from "@/components/ui/badge";
import { formatClassificationTypeLabel } from "@/features/expenses/presentation";
import type {
  MonthCompleteness,
  MonthCompletenessStatus,
  ReportingViewMode,
} from "@/features/reporting/monthly-report";
import { DEFAULT_REPORTING_VIEW_MODE } from "@/features/reporting/report-values";
import { formatMoneyWithCurrency } from "@/lib/money/format";

const MONTH_COMPLETENESS_PRESENTATION = {
  empty: { label: "Empty", tone: "neutral" },
  in_progress: { label: "In progress", tone: "warning" },
  complete: { label: "Complete", tone: "success" },
} as const satisfies Record<
  MonthCompletenessStatus,
  { label: string; tone: "neutral" | "warning" | "success" }
>;

export function getMonthCompletenessPresentation(status: MonthCompletenessStatus) {
  return MONTH_COMPLETENESS_PRESENTATION[status];
}

export function formatMonthInputValue(value: string) {
  return value.slice(0, 7);
}

type CompletenessNextStep = Pick<
  MonthCompleteness,
  | "status"
  | "pendingTransactionCount"
  | "unresolvedAttributionCount"
  | "importedTransactionCount"
  | "reviewedTransactionCount"
  | "waitingAccountCount"
  | "dueAccountCount"
  | "waitingRecurringCount"
>;

export const MONTH_CLOSE_RECURRING_ID = "month-close-recurring";

export function describeWaitingStatements(count: number) {
  return `${count} statement${count === 1 ? "" : "s"} waiting`;
}

export function describeDueStatements(count: number) {
  return `${count} statement${count === 1 ? "" : "s"} due this month`;
}

export function describeWaitingRecurring(count: number) {
  return `${count} recurring ${count === 1 ? "entry" : "entries"} waiting`;
}

export function describeWaitingLines(
  { statements, dueStatements = 0, recurring }: { statements: number; dueStatements?: number; recurring: number },
) {
  const parts: string[] = [];
  if (statements > 0 && recurring > 0) {
    parts.push(`${statements} statement${statements === 1 ? "" : "s"} and ${describeWaitingRecurring(recurring)}`);
  } else if (statements > 0) {
    parts.push(describeWaitingStatements(statements));
  } else if (recurring > 0) {
    parts.push(describeWaitingRecurring(recurring));
  }
  if (dueStatements > 0) {
    parts.push(describeDueStatements(dueStatements));
  }
  return parts.join(" and ");
}

export function getMonthCompletenessNextAction(completeness: CompletenessNextStep, month: string) {
  const monthKey = formatMonthInputValue(month);
  if (completeness.status === "empty") {
    return { href: "/transactions", label: "Import transactions" };
  }
  if (completeness.status !== "in_progress") {
    return { href: `/reports?month=${monthKey}&mode=${DEFAULT_REPORTING_VIEW_MODE}`, label: "View monthly report" };
  }
  if ((completeness.waitingAccountCount ?? 0) > 0 || (completeness.dueAccountCount ?? 0) > 0) {
    return { href: "/transactions", label: "Import statements" };
  }
  if (completeness.pendingTransactionCount > 0) {
    const count = completeness.pendingTransactionCount;
    return {
      href: `/transactions/review?month=${monthKey}`,
      label: `Review ${count} transaction${count === 1 ? "" : "s"}`,
    };
  }
  const unresolved = completeness.unresolvedAttributionCount ?? 0;
  if (unresolved === 0 && (completeness.waitingRecurringCount ?? 0) > 0) {
    return { href: `/?month=${monthKey}#${MONTH_CLOSE_RECURRING_ID}`, label: "Finish recurring entries" };
  }
  return {
    href: `/transactions/all?month=${monthKey}`,
    label: unresolved === 1 ? "Confirm people on 1 transaction" : `Confirm people on ${unresolved} transactions`,
  };
}

export function getMonthCompletenessProgressCopy(completeness: CompletenessNextStep) {
  if (completeness.status === "empty") {
    return "No imported or manual activity exists for this month.";
  }
  if (completeness.status === "in_progress") {
    const waiting = completeness.waitingAccountCount ?? 0;
    const due = completeness.dueAccountCount ?? 0;
    const unresolved = completeness.unresolvedAttributionCount ?? 0;
    const waitingRecurring = completeness.waitingRecurringCount ?? 0;
    const waitingCopy = waiting > 0
      ? `${describeWaitingStatements(waiting)}. Import the missing card statements to finish the month.`
      : null;
    const dueCopy = due > 0
      ? `${describeDueStatements(due)}. Import each card's transactions, or skip a card with none this month.`
      : null;
    const recurringCopy = waitingRecurring > 0
      ? `${describeWaitingRecurring(waitingRecurring)}. Enter or skip ${waitingRecurring === 1 ? "it" : "them"} in the monthly close on Home.`
      : null;
    let reviewCopy: string | null = null;
    if (completeness.pendingTransactionCount > 0) {
      reviewCopy = `${completeness.reviewedTransactionCount} of ${completeness.importedTransactionCount} imported transactions reviewed. Totals are based on reviewed transactions.`;
    } else if (unresolved > 0 || (!waitingCopy && !dueCopy && !recurringCopy)) {
      reviewCopy = `All ${completeness.importedTransactionCount} imported transactions are classified, but ${unresolved} classified transaction${unresolved === 1 ? "" : "s"} still need${unresolved === 1 ? "s" : ""} payer or income-recipient confirmation.`;
    }
    return [waitingCopy, dueCopy, recurringCopy, reviewCopy].filter(Boolean).join(" ");
  }
  if (completeness.importedTransactionCount === 0) {
    return "Manual activity exists and no imported transactions need review.";
  }
  return `All ${completeness.importedTransactionCount} imported transactions have been reviewed.`;
}

export function formatReportMonthLabel(value: string) {
  const parsed = new Date(`${value}T00:00:00.000Z`);

  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export function formatReportMoney(amount: number, currency: string) {
  return formatMoneyWithCurrency(amount, currency);
}

export function computeSavingsRateBadge(
  incomeTotal: number,
  savingsTotal: number,
): { label: string; tone: BadgeTone } | undefined {
  if (incomeTotal <= 0) {
    return undefined;
  }

  const roundedRate = Math.round((savingsTotal / incomeTotal) * 100) || 0;
  const tone: BadgeTone =
    roundedRate > 0 ? "positive" : roundedRate < 0 ? "negative" : "neutral";

  return {
    label: `${roundedRate}% saved`,
    tone,
  };
}

export function formatSourceKind(value: "imported_transaction" | "one_time_manual" | "recurring_generated") {
  switch (value) {
    case "imported_transaction":
      return "Imported";
    case "one_time_manual":
      return "Manual";
    case "recurring_generated":
      return "Recurring generated";
  }
}

export function formatReportingModeLabel(value: ReportingViewMode) {
  switch (value) {
    case "payment_date":
      return "By payment date";
    case "allocated_period":
      return "Service month";
  }
}

export function getPendingFxMonthNote(mode: ReportingViewMode) {
  return mode === "allocated_period" ? "Awaiting conversion is listed by transaction date, not service month." : null;
}

export const SPLIT_BILL_SERVICE_MONTH_NOTE = "A bill split over several months counts in each month it covers.";

export { formatClassificationTypeLabel };
