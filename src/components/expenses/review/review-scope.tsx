import {
  isReviewImportAll,
  REVIEW_IMPORT_ALL,
  reviewImportIsUnscoped,
  type ReviewSort,
} from "@/features/expenses/review-filtering";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { cardVariants } from "@/components/ui/card";
import { cn } from "@/lib/cn";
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

function statementStatus(item: ReviewQueueImportSummary): { label: string; tone: BadgeTone } {
  if (item.remainingCount === 0) return { label: "Complete", tone: "positive" };
  if (item.reviewedCount > 0) return { label: "In progress", tone: "warning" };
  return { label: "Unstarted", tone: "neutral" };
}

const statementRowClass =
  "flex w-full cursor-pointer items-start justify-between gap-4 rounded-lg px-3 py-2.5 text-start tabular-nums-lining transition-colors outline-none hover:bg-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary/40 data-[active=true]:bg-accent-soft data-[active=true]:text-accent-text";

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
    <article
      className={cn(
        cardVariants({ padding: "none" }),
        "review-scope relative z-[9] grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3.5 gap-y-1.5 py-2 ps-3.5 pe-3 review-scope-compact:grid-cols-[minmax(0,1fr)_auto]",
      )}
      ref={scopeRef}
    >
      <div className="min-w-0">
        <h2 className="truncate text-[0.95rem] font-semibold leading-tight tracking-[-0.015em] text-primary">
          {reviewHero.title}
        </h2>
        <p className="mt-0.5 truncate text-xs text-muted">{reviewHero.helper}</p>
      </div>
      <div
        className="flex items-center gap-2 whitespace-nowrap text-sm text-muted review-scope-compact:col-start-1"
        aria-label="Review progress"
      >
        {showLifetimeMeter ? (
          <div
            className="h-1.5 w-22 overflow-hidden rounded-full bg-subtle"
            role="progressbar"
            aria-label={monthScoped ? "Month review progress" : "Statement review progress"}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={activeReviewPercentage}
            aria-valuetext={`${activeReviewHandled} handled, ${activeReviewPercentage}% complete`}
          >
            <span
              className="block h-full rounded-full bg-accent-primary"
              style={{ width: `${activeReviewPercentage}%` }}
            />
          </div>
        ) : null}
        <span>
          <strong className="font-semibold tabular-nums-lining text-primary">{activeReviewRemaining}</strong> remaining
        </span>
      </div>

      {statementLibrary.length > 0 ? (
        <details className="group/switcher relative review-scope-compact:col-start-2 review-scope-compact:row-span-2 review-scope-compact:row-start-1 review-scope-compact:self-center">
          <summary className="inline-flex h-8 cursor-pointer list-none items-center whitespace-nowrap rounded-full border border-default bg-surface px-3 text-xs font-semibold text-primary outline-none transition-colors marker:hidden hover:border-strong hover:bg-subtle focus-visible:ring-2 focus-visible:ring-accent-primary/40 group-open/switcher:border-accent-primary/30 group-open/switcher:bg-accent-soft [&::-webkit-details-marker]:hidden">
            Switch statement
          </summary>
          <div className="absolute end-0 top-[calc(100%+0.35rem)] z-20 grid max-h-[min(20rem,50vh)] w-[min(26rem,calc(100vw-2rem))] origin-top-right gap-0.5 overflow-auto rounded-xl border border-default bg-surface p-1.5 shadow-popover motion-safe:animate-review-menu">
            <button
              className={statementRowClass}
              data-active={explicitAllRemaining}
              type="button"
              aria-pressed={explicitAllRemaining}
              onClick={() => selectImportForReview(REVIEW_IMPORT_ALL)}
            >
              <div className="min-w-0">
                <strong className="block text-sm font-semibold">All remaining</strong>
                <p className="text-xs text-muted">{summary.queueCount} transactions remaining</p>
              </div>
            </button>
            {statementLibrary.map((item) => {
              const status = statementStatus(item);
              return (
                <button
                  className={statementRowClass}
                  data-active={importFilter === item.importId}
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
                  <div className="min-w-0">
                    <strong className="block break-words text-sm font-semibold">{item.originalFilename}</strong>
                    <p className="text-xs text-muted">
                      {item.sourceName ?? "Unknown source"} · {item.remainingCount} left ·{" "}
                      {item.reviewedCount} handled
                    </p>
                  </div>
                  <div className="grid shrink-0 justify-items-end gap-1.5 text-xs text-muted">
                    <Badge tone={status.tone} size="sm">{status.label}</Badge>
                    <span>{formatReviewImportRange(item)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </details>
      ) : null}
    </article>
  );
}
