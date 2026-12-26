import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, cardVariants } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/cn";
import { REVIEW_IMPORT_ALL } from "@/features/expenses/review-filtering";
import type {
  ExpenseTransactionItem,
  ReviewQueueImportSummary,
  ReviewQueueResponse,
  ReviewQueueSummary,
} from "@/features/expenses/types";

import { ReviewQueueTable } from "./review-queue-table";

function ReviewClearedCard({
  badge,
  title,
  description,
  actions,
}: {
  badge: string;
  title: string;
  description: string;
  actions: ReactNode;
}) {
  return (
    <Card as="div" variant="subtle" className="my-3 flex flex-col items-start gap-3 border-dashed bg-accent-soft/40">
      <Badge tone="positive">{badge}</Badge>
      <h3 className="text-base font-semibold tracking-[-0.015em] text-primary"><bdi>{title}</bdi></h3>
      <p className="text-sm text-muted">{description}</p>
      <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
    </Card>
  );
}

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
    <article
      className={cn(
        cardVariants({ padding: "none" }),
        "review-list z-[1] col-start-1 min-h-0 min-w-0 overflow-hidden px-4 py-3 pb-[calc(0.75rem+var(--review-batch-dock-height,0px))] in-[.review-workspace-locked]:flex in-[.review-workspace-locked]:flex-col in-[.review-workspace-locked]:[&>:not(.review-table-wrap)]:flex-none",
      )}
    >
      <div className="flex min-w-0 items-center justify-between gap-3 review-narrow:grid review-narrow:items-stretch">
        <h2 className="sr-only">Review queue</h2>
        {pagination.totalPages > 1 ? (
          <p className="min-w-0 truncate text-[0.82rem] text-muted" aria-live="polite">
            {visibleQueue.length} of {pagination.filteredCount} on this page
            <span className="sr-only"> The highlighted row is the one in the panel. Checkboxes only mark rows for a batch.</span>
          </p>
        ) : (
          <p className="sr-only">The highlighted row is the one in the panel. Checkboxes only mark rows for a batch.</p>
        )}
        <div className="ms-auto flex flex-none items-center gap-3">
          {filtersActive ? <Button variant="ghost" size="sm" className="text-accent-text" onClick={clearFilters}>Clear filters</Button> : null}
          {selectedIds.length === 0 ? (
            <Button variant="ghost" size="sm" className="text-accent-text" onClick={toggleAllVisible} disabled={visibleQueue.length === 0}>
              Mark all {visibleQueue.length}
            </Button>
          ) : null}
        </div>
      </div>

      {children}

      {isLoading ? <p className="py-3 text-sm text-muted" role="status">Loading review queue...</p> : null}

      {!isLoading && activeImportSummary && activeImportSummary.remainingCount === 0 ? (
        <ReviewClearedCard
          badge="Statement complete"
          title={`${activeImportSummary.originalFilename} is ready.`}
          description={`${activeImportSummary.reviewedCount} transaction${activeImportSummary.reviewedCount === 1 ? "" : "s"} handled. Nothing from this statement still needs review.`}
          actions={
            <>
              <Button onClick={() => selectImportForReview(REVIEW_IMPORT_ALL)}>
                Review remaining work
              </Button>
              <ButtonLink variant="secondary" href={queueClearReportHref}>
                {queueClearReportLabel}
              </ButtonLink>
            </>
          }
        />
      ) : null}

      {!isLoading && !activeImportSummary && summary.queueCount === 0 ? (
        summary.totalTransactionCount > 0 ? (
          <ReviewClearedCard
            badge="Queue clear"
            title="All imported transactions are reviewed."
            description={`${summary.reviewedCount} reviewed transaction${summary.reviewedCount === 1 ? "" : "s"} are ready for History and the matching report month.`}
            actions={
              <>
                <ButtonLink href={queueClearReportHref}>
                  {queueClearReportLabel}
                </ButtonLink>
                <ButtonLink variant="secondary" href={queueClearHistoryHref}>
                  Open History
                </ButtonLink>
              </>
            }
          />
        ) : (
          <EmptyState
            variant="plain"
            headingLevel="h3"
            title="No transactions are waiting for review right now."
          />
        )
      ) : null}

      {!isLoading && (!activeImportSummary || activeImportSummary.remainingCount > 0) && summary.queueCount > 0 && pagination.filteredCount === 0 ? (
        <EmptyState
          variant="plain"
          headingLevel="h3"
          className="review-empty-filtered"
          title="No transactions match these filters."
          description="Clear a filter or choose another review view."
          actions={<Button variant="secondary" onClick={clearFilters}>Clear all filters</Button>}
        />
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
        <nav
          className="flex items-center justify-between gap-4 border-t border-default pt-4 review-stacked:grid"
          aria-label="Review queue pages"
        >
          <Button
            variant="secondary"
            disabled={pagination.page <= 1}
            onClick={() => setPage((current) => Math.max(current - 1, 1))}
          >
            Previous page
          </Button>
          <p className="text-sm text-muted" aria-live="polite">
            Page <strong className="font-semibold text-primary">{pagination.page}</strong> of <strong className="font-semibold text-primary">{pagination.totalPages}</strong>
          </p>
          <Button
            variant="secondary"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => setPage((current) => Math.min(current + 1, pagination.totalPages))}
          >
            Next page
          </Button>
        </nav>
      ) : null}
    </article>
  );
}
