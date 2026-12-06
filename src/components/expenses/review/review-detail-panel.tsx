import Link from "next/link";

import {
  formatExpenseAmount,
  formatTransactionDateLabel,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import type { ExpenseTransactionItem } from "@/features/expenses/types";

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
  return (
    <article
      className={`card review-detail${panelMotion.swapped ? " is-swapping" : ""}`}
      data-panel-mode={panelMode}
    >
      <div className={`review-detail-header${showWideBatch ? " is-batch" : ""}`} key={panelMode}>
        {showWideBatch ? (
          <div className="review-detail-title">
            <div>
              <h2>{selectedIds.length} transactions</h2>
              <p className="muted-text">One classification applies to every marked row.</p>
            </div>
          </div>
        ) : (
          <div className="review-detail-title">
            <div className="review-detail-identity">
              <h2>This transaction</h2>
              {selectedTransaction ? (
                <CopyMerchantName
                  key={selectedTransaction.id}
                  name={getTransactionMerchant(selectedTransaction)}
                />
              ) : (
                <p className="muted-text">Choose a row to classify it.</p>
              )}
              <p className="sr-only">Classify this row here. Checkboxes only mark other rows for a batch.</p>
            </div>
            {selectedTransaction ? (
              <div className="review-detail-facts">
                <strong>
                  {formatExpenseAmount(selectedTransaction)}
                </strong>
                <time dateTime={selectedTransaction.transactionDate}>
                  {formatTransactionDateLabel(selectedTransaction.transactionDate)}
                </time>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <div className="review-detail-body" key={`${panelMode}-body`}>
        {showWideBatch ? (
          <ReviewBatchPanel
            markedPreview={markedPreview}
            markedRemainder={markedRemainder}
            bulkFields={bulkFields}
          />
        ) : !selectedTransaction ? (
          <p className="empty-state">
            Choose a queue row to review it. If you came from History, the chosen
            transaction will appear here automatically.
          </p>
        ) : (
          children
        )}
      </div>

      {showWideBatch ? (
        <div className="action-row review-decision-actions" key="batch-actions">
          <button
            className="button"
            type="button"
            disabled={isApplyingBulk}
            aria-busy={isApplyingBulk}
            onClick={applyBulk}
          >
            {isApplyingBulk ? "Applying..." : `Apply to ${selectedIds.length} transactions`}
          </button>
          <button className="button button-secondary" type="button" onClick={clearMarks}>
            Clear marks
          </button>
        </div>
      ) : selectedTransaction ? (
        <div className="action-row review-decision-actions" key="single-actions">
          <button
            className="button"
            type="button"
            disabled={isSavingSingleBusy}
            aria-busy={isSavingSingleBusy}
            onClick={saveSingle}
          >
            {isSavingSingleBusy ? "Saving…" : nextTransactionId ? "Save and next  ⌘↵" : "Save classification  ⌘↵"}
          </button>
          {previousTransactionId ? <button className="button button-secondary" type="button" onClick={() => setSelectedTransactionId(previousTransactionId)}>Previous</button> : null}
          {nextTransactionId ? <button className="link-button" type="button" onClick={() => setSelectedTransactionId(nextTransactionId)}>Skip for now <kbd>S</kbd></button> : null}
          <Link className="button button-secondary" href={selectedHistoryHref}>
            Open in History
          </Link>
        </div>
      ) : null}
    </article>
  );
}
