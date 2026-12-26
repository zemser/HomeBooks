import {
  formatExpenseAmount,
  formatTransactionDateLabel,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import type { ExpenseTransactionItem } from "@/features/expenses/types";
import { Button, ButtonLink } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { Kbd } from "@/components/ui/kbd";
import { MoneyAmount } from "@/components/ui/money-amount";
import { cn } from "@/lib/cn";

import { CopyMerchantName } from "./copy-merchant-name";
import { ReviewBatchPanel } from "./review-batch-panel";

export function ReviewDetailPanel({
  panelMotion,
  panelMode,
  showWideBatch,
  selectedIds,
  selectedTransaction,
  markedPreview,
  markedRemainder,
  bulkFields,
  children,
  isApplyingBulk,
  applyBulk,
  clearMarks,
  isSavingSingleBusy,
  saveSingle,
  nextTransactionId,
  previousTransactionId,
  setSelectedTransactionId,
  selectedHistoryHref,
}: {
  panelMotion: { mode: "batch" | "single"; swapped: boolean };
  panelMode: "batch" | "single";
  showWideBatch: boolean;
  selectedIds: string[];
  selectedTransaction: ExpenseTransactionItem | null;
  markedPreview: ExpenseTransactionItem[];
  markedRemainder: number;
  bulkFields: React.ReactNode;
  children: React.ReactNode;
  isApplyingBulk: boolean;
  applyBulk: () => void;
  clearMarks: () => void;
  isSavingSingleBusy: boolean;
  saveSingle: () => void;
  nextTransactionId: string | null | undefined;
  previousTransactionId: string | null | undefined;
  setSelectedTransactionId: (transactionId: string) => void;
  selectedHistoryHref: string;
}) {

  const swapAnimationClass = panelMotion.swapped ? "motion-safe:animate-review-fade" : undefined;
  const actionRowClass =
    "review-decision-actions mt-2.5 flex flex-none flex-wrap items-center gap-x-2.5 gap-y-2 border-t border-default pt-2.5 review-narrow:grid review-narrow:[&>*]:w-full";

  return (
    <article
      className={cn(
        cardVariants({ padding: "none" }),
        "review-detail sticky top-[4.5rem] z-[2] col-start-2 flex max-h-[calc(100vh-5.25rem)] min-h-0 min-w-0 flex-col overflow-hidden pt-4 pb-[0.9rem] ps-[1.15rem] pe-[1.35rem] in-[.review-workspace-locked]:static in-[.review-workspace-locked]:h-full in-[.review-workspace-locked]:max-h-none review-stacked:static review-stacked:max-h-none",
        panelMotion.swapped && "is-swapping",
      )}
      data-panel-mode={panelMode}
    >
      <div
        className={cn("review-detail-header flex-none", showWideBatch && "is-batch", swapAnimationClass)}
        key={panelMode}
      >
        {showWideBatch ? (
          <div className="relative flex min-w-0 items-start justify-between gap-3.5">
            <div>
              <h2 className="text-[1.15rem] font-bold leading-tight tracking-[-0.02em] text-primary">
                {selectedIds.length} transactions
              </h2>
              <p className="mt-0.5 text-sm text-muted">One classification applies to every marked row.</p>
            </div>
          </div>
        ) : (
          <div className="relative flex min-w-0 items-start justify-between gap-3.5">
            <div className="review-detail-identity min-w-0 flex-auto">
              <h2 className="sr-only">This transaction</h2>
              {selectedTransaction ? (
                <CopyMerchantName
                  key={selectedTransaction.id}
                  name={getTransactionMerchant(selectedTransaction)}
                />
              ) : (
                <p className="text-sm text-muted">Choose a row to classify it.</p>
              )}
              <p className="sr-only">Classify this row here. Checkboxes only mark other rows for a batch.</p>
            </div>
            {selectedTransaction ? (
              <div className="review-detail-facts grid flex-none justify-items-end gap-px self-start pe-[0.15rem] pt-[0.12rem] whitespace-nowrap tabular-nums">
                <MoneyAmount
                  formatted={formatExpenseAmount(selectedTransaction)}
                  className="text-[0.95rem] font-semibold tracking-[-0.02em]"
                />
                <time className="text-xs text-muted" dateTime={selectedTransaction.transactionDate}>
                  {formatTransactionDateLabel(selectedTransaction.transactionDate)}
                </time>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <div
        className={cn(
          "review-detail-body -mx-[0.45rem] min-h-0 flex-auto overflow-auto overscroll-contain px-[0.45rem] pt-3",
          swapAnimationClass,
        )}
        key={`${panelMode}-body`}
      >
        {showWideBatch ? (
          <ReviewBatchPanel
            markedPreview={markedPreview}
            markedRemainder={markedRemainder}
            bulkFields={bulkFields}
          />
        ) : !selectedTransaction ? (
          <p className="py-6 text-center text-sm text-muted">
            Choose a queue row to review it. If you came from History, the chosen
            transaction will appear here automatically.
          </p>
        ) : (
          children
        )}
      </div>

      {showWideBatch ? (
        <div className={cn(actionRowClass, swapAnimationClass)} key="batch-actions">
          <Button
            disabled={isApplyingBulk}
            aria-busy={isApplyingBulk}
            onClick={applyBulk}
          >
            {isApplyingBulk ? "Applying..." : `Apply to ${selectedIds.length} transactions`}
          </Button>
          <Button variant="secondary" onClick={clearMarks}>Clear marks</Button>
        </div>
      ) : selectedTransaction ? (
        <div className={cn(actionRowClass, swapAnimationClass)} key="single-actions">
          <Button
            disabled={isSavingSingleBusy}
            aria-busy={isSavingSingleBusy}
            onClick={saveSingle}
          >
            {isSavingSingleBusy ? "Saving…" : nextTransactionId ? "Save and next  ⌘↵" : "Save classification  ⌘↵"}
          </Button>
          {previousTransactionId ? (
            <Button variant="secondary" onClick={() => setSelectedTransactionId(previousTransactionId)}>
              Previous
            </Button>
          ) : null}
          {nextTransactionId ? (
            <Button variant="ghost" className="text-accent-text" onClick={() => setSelectedTransactionId(nextTransactionId)}>
              Skip for now <Kbd>S</Kbd>
            </Button>
          ) : null}
          <ButtonLink variant="secondary" href={selectedHistoryHref}>
            Open in History
          </ButtonLink>
        </div>
      ) : null}
    </article>
  );
}
