import type {
  ExpenseTransactionItem,
  ReviewQueueImportSummary,
} from "@/features/expenses/types";

export function getSelectedTransaction(input: {
  queue: ExpenseTransactionItem[];
  focusTransaction: ExpenseTransactionItem | null;
  selectedTransactionId: string | null;
}) {
  if (!input.selectedTransactionId) {
    return null;
  }

  return (
    input.queue.find((transaction) => transaction.id === input.selectedTransactionId) ??
    (input.focusTransaction?.id === input.selectedTransactionId ? input.focusTransaction : null)
  );
}

export function formatReviewImportRange(item: ReviewQueueImportSummary) {
  if (!item.earliestTransactionDate || !item.latestTransactionDate) {
    return "Unknown period";
  }

  const earliest = item.earliestTransactionDate.slice(0, 7);
  const latest = item.latestTransactionDate.slice(0, 7);

  const formatter = new Intl.DateTimeFormat("en", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  if (earliest === latest) {
    return formatter.format(new Date(`${earliest}-01T00:00:00.000Z`));
  }

  return `${formatter.format(new Date(`${earliest}-01T00:00:00.000Z`))} to ${formatter.format(
    new Date(`${latest}-01T00:00:00.000Z`),
  )}`;
}

export function formatReviewReportMonth(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}-01T00:00:00.000Z`));
}
