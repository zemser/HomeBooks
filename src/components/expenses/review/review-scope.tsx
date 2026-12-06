import {
  isReviewImportAll,
  REVIEW_IMPORT_ALL,
  reviewImportIsUnscoped,
  type ReviewSort,
} from "@/features/expenses/review-filtering";
import type {
  ExpenseTransactionItem,
  ReviewQueueImportSummary,
  ReviewQueueSummary,
} from "@/features/expenses/types";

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

export function ReviewScope({
  scopeRef,
  reviewHero,
  showLifetimeMeter,
  monthScoped,
  activeReviewPercentage,
  activeReviewHandled,
  activeReviewRemaining,
  statementLibrary,
  explicitAllRemaining,
  importFilter,
  summary,
  selectImportForReview,
}: {
  scopeRef: React.RefObject<HTMLElement | null>;
  reviewHero: { title: string; helper: string };
  showLifetimeMeter: boolean;
  monthScoped: boolean;
  activeReviewPercentage: number;
  activeReviewHandled: number;
  activeReviewRemaining: number;
  statementLibrary: ReviewQueueImportSummary[];
  explicitAllRemaining: boolean;
  importFilter: string;
  summary: ReviewQueueSummary;
  selectImportForReview: (importId: string) => void;
}) {
  return (
    <article className="review-scope" ref={scopeRef}>
      <div className="review-scope-identity">
        <h2>{reviewHero.title}</h2>
        <p>{reviewHero.helper}</p>
      </div>
      <div className="review-scope-progress" aria-label="Review progress">
        {showLifetimeMeter ? (
          <div
            className="progress-meter"
            role="progressbar"
            aria-label={monthScoped ? "Month review progress" : "Statement review progress"}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={activeReviewPercentage}
            aria-valuetext={`${activeReviewHandled} handled, ${activeReviewPercentage}% complete`}
          >
            <span
              className="progress-meter-fill"
              style={{ width: `${activeReviewPercentage}%` }}
            />
          </div>
        ) : null}
        <span><strong>{activeReviewRemaining}</strong> remaining</span>
      </div>

      {statementLibrary.length > 0 ? (
        <details className="review-import-switcher">
          <summary>Switch statement</summary>
          <div className="stack compact">
          <button
            className={`activity-row review-import-row ${explicitAllRemaining ? "is-active" : ""}`}
            type="button"
            aria-pressed={explicitAllRemaining}
            onClick={() => selectImportForReview(REVIEW_IMPORT_ALL)}
          >
            <div><strong>All remaining</strong><p>{summary.queueCount} transactions remaining</p></div>
          </button>
          {statementLibrary.map((item) => (
            <button
              className={`activity-row review-import-row ${
                importFilter === item.importId ? "is-active" : ""
              }`}
              type="button"
              aria-pressed={importFilter === item.importId}
              aria-label={
                item.remainingCount > 0
                  ? `Review ${item.originalFilename}, ${item.remainingCount} transactions left`
                  : `Open ${item.originalFilename}, statement complete`
              }
              onClick={() => selectImportForReview(item.importId)}
              key={item.importId}
            >
              <div>
                <strong>{item.originalFilename}</strong>
                <p>
                  {item.sourceName ?? "Unknown source"} · {item.remainingCount} left ·{" "}
                  {item.reviewedCount} handled
                </p>
              </div>
              <div className="activity-meta">
                <span
                  className={`badge ${
                    item.remainingCount === 0
                      ? "badge-success"
                      : item.reviewedCount > 0
                        ? "badge-warning"
                        : "badge-neutral"
                  }`}
                >
                  {item.remainingCount === 0 ? "Complete" : item.reviewedCount > 0 ? "In progress" : "Unstarted"}
                </span>
                <span>{formatReviewImportRange(item)}</span>
              </div>
            </button>
          ))}
          </div>
        </details>
      ) : null}
    </article>
  );
}
