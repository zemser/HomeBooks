import { RefundLink } from "@/components/expenses/refund-link";
import type { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import { formatClassificationTypeLabel } from "@/features/expenses/presentation";
import type { ExpenseTransactionItem } from "@/features/expenses/types";

export function ReviewDetailForm({
  selectedTransaction,
  selectedTransactionInQueue,
  focusTransaction,
  selectedCount,
  isStacked,
  isBatching,
  selectedTransactionCurrencyState,
  acceptSuggestion,
  children,
}: {
  selectedTransaction: ExpenseTransactionItem;
  selectedTransactionInQueue: boolean;
  focusTransaction: ExpenseTransactionItem | null;
  selectedCount: number;
  isStacked: boolean;
  isBatching: boolean;
  selectedTransactionCurrencyState: ReturnType<typeof getCurrencyNormalizationDisplayState> | null;
  acceptSuggestion: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="stack review-detail-form">
      {!selectedTransactionInQueue && focusTransaction ? (
        <p className="status warning">
          This transaction is already classified, so it is shown here as a focused
          edit rather than as part of the default queue.
        </p>
      ) : null}

      {selectedCount === 1 ? (
        <p className="helper-text">Check more rows to classify them together in this panel.</p>
      ) : null}
      {isStacked && isBatching ? (
        <p className="helper-text">Saving here classifies this row only.</p>
      ) : null}

      {selectedTransactionCurrencyState?.tone === "warning" && selectedTransactionCurrencyState.label ? (
        <div className="stack compact">
          <span className="badge badge-warning">{selectedTransactionCurrencyState.label}</span>
          {selectedTransactionCurrencyState.fullDescription ? (
            <p className="helper-text">{selectedTransactionCurrencyState.fullDescription}</p>
          ) : null}
        </div>
      ) : null}

      {selectedTransaction.direction === "credit" &&
        selectedTransaction.valuationPolicy === "previous-month-v1" && selectedTransaction.valuationState !== "recorded" &&
        selectedTransaction.settlementCurrency && selectedTransaction.settlementCurrency !== selectedTransaction.workspaceCurrency &&
        !selectedTransaction.refundOfTransactionId ? <RefundLink key={selectedTransaction.id} creditId={selectedTransaction.id} /> : null}
      {selectedTransaction.suggestion ? (
        <section className={`classification-suggestion-card ${selectedTransaction.suggestion.confidence}`} aria-label="Suggested classification">
          <div>
            <span className="eyebrow">{selectedTransaction.suggestion.confidence === "strong" ? "Strong suggestion" : "Likely suggestion"}</span>
            <h3>
              {formatClassificationTypeLabel(selectedTransaction.suggestion.classificationType)}
              {selectedTransaction.suggestion.category ? ` · ${selectedTransaction.suggestion.category}` : ""}
            </h3>
            <p>
              {selectedTransaction.suggestion.source === "saved_rule" ? "Saved merchant classification. Confirm the people for this transaction. Save the rule again to enable account-based attribution on future imports." : `Based on ${selectedTransaction.suggestion.supportingTransactionCount} of ${selectedTransaction.suggestion.matchingTransactionCount} previous transactions from this merchant. People follow this account, not previous purchases.`}
            </p>
          </div>
          <button className="button button-secondary" type="button" onClick={acceptSuggestion}>Accept suggestion</button>
        </section>
      ) : null}
      {children}
    </div>
  );
}
