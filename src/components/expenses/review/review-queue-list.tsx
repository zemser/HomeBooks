import Link from "next/link";

import { REVIEW_IMPORT_ALL } from "@/features/expenses/review-filtering";
import type {
  ExpenseTransactionItem,
  ReviewQueueImportSummary,
  ReviewQueueResponse,
  ReviewQueueSummary,
} from "@/features/expenses/types";

import { ReviewQueueTable } from "./review-queue-table";

export function ReviewQueueList({
  pagination,
  visibleQueue,
  filtersActive,
  clearFilters,
  selectedIds,
  toggleAllVisible,
  isLoading,
  activeImportSummary,
  summary,
  selectImportForReview,
  queueClearReportHref,
  queueClearReportLabel,
  queueClearHistoryHref,
  showSourceColumn,
  allVisibleSelected,
  selectedTransactionId,
  setSelectedTransactionId,
  toggleSelectedTransaction,
  setPage,
  children,
}: {
  pagination: ReviewQueueResponse["pagination"];
  visibleQueue: ExpenseTransactionItem[];
  filtersActive: boolean;
  clearFilters: () => void;
  selectedIds: string[];
  toggleAllVisible: () => void;
  isLoading: boolean;
  activeImportSummary: ReviewQueueImportSummary | null;
  summary: ReviewQueueSummary;
  selectImportForReview: (importId: string) => void;
  queueClearReportHref: string;
  queueClearReportLabel: string;
  queueClearHistoryHref: string;
  showSourceColumn: boolean;
  allVisibleSelected: boolean;
  selectedTransactionId: string | null;
  setSelectedTransactionId: (transactionId: string) => void;
  toggleSelectedTransaction: (transactionId: string) => void;
  setPage: (update: (current: number) => number) => void;
  children: React.ReactNode;
}) {
  return (
    <article className="card review-list">
      <div className="review-list-meta">
        <h2 className="sr-only">Review queue</h2>
        {pagination.totalPages > 1 ? (
          <p className="helper-text" aria-live="polite">
            {visibleQueue.length} of {pagination.filteredCount} on this page
            <span className="sr-only"> The highlighted row is the one in the panel. Checkboxes only mark rows for a batch.</span>
          </p>
        ) : (
          <p className="sr-only">The highlighted row is the one in the panel. Checkboxes only mark rows for a batch.</p>
        )}
        <div className="review-list-meta-actions">
          {filtersActive ? <button className="link-button" type="button" onClick={clearFilters}>Clear filters</button> : null}
          {selectedIds.length === 0 ? (
            <button className="link-button" type="button" onClick={toggleAllVisible} disabled={visibleQueue.length === 0}>
              Mark all {visibleQueue.length}
            </button>
          ) : null}
        </div>
      </div>

      {children}

      {isLoading ? <p className="status">Loading review queue...</p> : null}

      {!isLoading && activeImportSummary && activeImportSummary.remainingCount === 0 ? (
        <div className="home-focus-card">
          <span className="badge badge-neutral">Statement complete</span>
          <h3>{activeImportSummary.originalFilename} is ready.</h3>
          <p>
            {activeImportSummary.reviewedCount} transaction{activeImportSummary.reviewedCount === 1 ? "" : "s"} handled. Nothing from this statement still needs review.
          </p>
          <div className="action-row">
            <button className="button" type="button" onClick={() => selectImportForReview(REVIEW_IMPORT_ALL)}>
              Review remaining work
            </button>
            <Link className="button button-secondary" href={queueClearReportHref}>
              {queueClearReportLabel}
            </Link>
          </div>
        </div>
      ) : null}

      {!isLoading && !activeImportSummary && summary.queueCount === 0 ? (
        summary.totalTransactionCount > 0 ? (
          <div className="home-focus-card">
            <span className="badge badge-neutral">Queue clear</span>
            <h3>All imported transactions are reviewed.</h3>
            <p>
              {summary.reviewedCount} reviewed transaction
              {summary.reviewedCount === 1 ? "" : "s"} are ready for History and the
              matching report month.
            </p>
            <div className="action-row">
              <Link className="button" href={queueClearReportHref}>
                {queueClearReportLabel}
              </Link>
              <Link className="button button-secondary" href={queueClearHistoryHref}>
                Open History
              </Link>
            </div>
          </div>
        ) : (
          <p className="empty-state">No transactions are waiting for review right now.</p>
        )
      ) : null}

      {!isLoading && (!activeImportSummary || activeImportSummary.remainingCount > 0) && summary.queueCount > 0 && pagination.filteredCount === 0 ? (
        <div className="empty-state review-empty-filtered">
          <strong>No transactions match these filters.</strong>
          <p>Clear a filter or choose another review view.</p>
          <button className="button button-secondary" type="button" onClick={clearFilters}>Clear all filters</button>
        </div>
      ) : null}

      {!isLoading && visibleQueue.length > 0 ? (
        <ReviewQueueTable
          visibleQueue={visibleQueue}
          showSourceColumn={showSourceColumn}
          allVisibleSelected={allVisibleSelected}
          selectedTransactionId={selectedTransactionId}
          selectedIds={selectedIds}
          toggleAllVisible={toggleAllVisible}
          setSelectedTransactionId={setSelectedTransactionId}
          toggleSelectedTransaction={toggleSelectedTransaction}
        />
      ) : null}
      {!isLoading && pagination.filteredCount > 0 && pagination.totalPages > 1 ? (
        <nav className="review-pagination" aria-label="Review queue pages">
          <button
            className="button button-secondary"
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => setPage((current) => Math.max(current - 1, 1))}
          >
            Previous page
          </button>
          <p aria-live="polite">
            Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong>
          </p>
          <button
            className="button button-secondary"
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => setPage((current) => Math.min(current + 1, pagination.totalPages))}
          >
            Next page
          </button>
        </nav>
      ) : null}
    </article>
  );
}
