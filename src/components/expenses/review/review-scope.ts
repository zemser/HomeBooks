import {
  isReviewImportAll,
  reviewImportIsUnscoped,
  type ReviewSort,
} from "@/features/expenses/review-filtering";
import type { ExpenseTransactionItem, ReviewQueueSummary } from "@/features/expenses/types";

import { formatReviewImportRange, formatReviewReportMonth } from "./review-format";

export function deriveReviewScope({
  summary,
  importFilter,
  monthFilter,
  accountFilter,
  minimumAmount,
  maximumAmount,
  sort,
  visibleQueue,
  defaultImportId,
}: {
  summary: ReviewQueueSummary;
  importFilter: string;
  monthFilter: string;
  accountFilter: string;
  minimumAmount: string;
  maximumAmount: string;
  sort: ReviewSort;
  visibleQueue: ExpenseTransactionItem[];
  defaultImportId: string;
}) {
  const activeImportSummary = reviewImportIsUnscoped(importFilter) ? null : summary.selectedImport;
  const monthSummary = summary.selectedMonth;
  const explicitAllRemaining = isReviewImportAll(importFilter);
  const monthScoped = monthFilter !== "all" && reviewImportIsUnscoped(importFilter);
  const statementCount = summary.remainingByImport.length;
  const activeReviewTotal = activeImportSummary?.totalCount
    ?? (monthScoped ? monthSummary?.totalCount : null)
    ?? summary.totalTransactionCount;
  const activeReviewHandled = activeImportSummary?.reviewedCount
    ?? (monthScoped ? monthSummary?.reviewedCount : null)
    ?? summary.reviewedCount;
  const activeReviewRemaining = activeImportSummary?.remainingCount
    ?? (monthScoped ? monthSummary?.remainingCount : null)
    ?? summary.queueCount;
  const activeReviewPercentage = activeReviewTotal === 0
    ? 100
    : Math.round((activeReviewHandled / activeReviewTotal) * 100);
  const showLifetimeMeter = Boolean(activeImportSummary) || monthScoped;
  const statementLibrary =
    summary.statementLibrary.length > 0 ? summary.statementLibrary : summary.remainingByImport;
  const sharedSourceKey = visibleQueue[0]
    ? `${visibleQueue[0].importSourceName ?? ""}|${visibleQueue[0].accountDisplayName}`
    : null;
  const showSourceColumn = sharedSourceKey !== null && visibleQueue.some((transaction) =>
    `${transaction.importSourceName ?? ""}|${transaction.accountDisplayName}` !== sharedSourceKey,
  );
  const sharedAccountName = !showSourceColumn && visibleQueue[0]
    ? visibleQueue[0].accountDisplayName.trim() || null
    : null;
  const reviewHero = activeImportSummary
    ? {
        title: activeImportSummary.originalFilename,
        helper: `${activeImportSummary.sourceName ?? "Imported statement"} · ${formatReviewImportRange(activeImportSummary)}`,
      }
    : monthScoped
      ? {
          title: formatReviewReportMonth(monthFilter),
          helper: `${activeReviewRemaining} remaining in this month`,
        }
      : explicitAllRemaining
        ? {
            title: `${summary.queueCount} remaining across ${statementCount} statement${statementCount === 1 ? "" : "s"}`,
            helper: `${summary.reviewedCount} handled of ${summary.totalTransactionCount} imported overall`,
          }
        : {
            title: "Imported statements",
            helper: `${statementCount} statement${statementCount === 1 ? "" : "s"} still in progress`,
          };
  if (sharedAccountName && !reviewHero.helper.includes(sharedAccountName)) {
    reviewHero.helper = `${reviewHero.helper} · ${sharedAccountName}`;
  }
  const advancedFilterCount = [
    monthFilter !== "all",
    explicitAllRemaining ||
      (!reviewImportIsUnscoped(importFilter) && importFilter !== defaultImportId),
    accountFilter !== "all",
    Boolean(minimumAmount),
    Boolean(maximumAmount),
    sort !== "newest",
  ].filter(Boolean).length;

  return {
    activeImportSummary,
    monthScoped,
    explicitAllRemaining,
    activeReviewPercentage,
    activeReviewHandled,
    activeReviewRemaining,
    showLifetimeMeter,
    statementLibrary,
    showSourceColumn,
    reviewHero,
    advancedFilterCount,
  };
}
