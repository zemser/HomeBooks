import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldDescription } from "@/components/ui/field";
import { StatusBanner } from "@/components/ui/status-banner";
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
    <div className="review-detail-form flex flex-col gap-[0.7rem]">
      {!selectedTransactionInQueue && focusTransaction ? (
        <StatusBanner tone="warning" role="note">
          This transaction is already classified, so it is shown here as a focused
          edit rather than as part of the default queue.
        </StatusBanner>
      ) : null}

      {selectedCount === 1 ? (
        <FieldDescription>Check more rows to classify them together in this panel.</FieldDescription>
      ) : null}
      {isStacked && isBatching ? (
        <FieldDescription>Saving here classifies this row only.</FieldDescription>
      ) : null}

      {selectedTransactionCurrencyState?.tone === "warning" && selectedTransactionCurrencyState.label ? (
        <div className="flex flex-col items-start gap-2">
          <Badge tone="warning">{selectedTransactionCurrencyState.label}</Badge>
          {selectedTransactionCurrencyState.fullDescription ? (
            <FieldDescription>{selectedTransactionCurrencyState.fullDescription}</FieldDescription>
          ) : null}
        </div>
      ) : null}

      {selectedTransaction.direction === "credit" &&
        selectedTransaction.valuationPolicy === "previous-month-v1" && selectedTransaction.valuationState !== "recorded" &&
        selectedTransaction.settlementCurrency && selectedTransaction.settlementCurrency !== selectedTransaction.workspaceCurrency &&
        !selectedTransaction.refundOfTransactionId ? <RefundLink key={selectedTransaction.id} creditId={selectedTransaction.id} /> : null}
      {selectedTransaction.suggestion ? (
        <section
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-xl border border-accent-primary/20 bg-accent-soft/60 p-4 review-stacked:grid-cols-1 review-stacked:items-stretch"
          aria-label="Suggested classification"
        >
          <div className="min-w-0">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-accent-text">
              {selectedTransaction.suggestion.confidence === "strong" ? "Strong suggestion" : "Likely suggestion"}
            </span>
            <h3 className="mt-1 text-base font-semibold tracking-[-0.015em] text-primary">
              {formatClassificationTypeLabel(selectedTransaction.suggestion.classificationType)}
              {selectedTransaction.suggestion.category ? ` · ${selectedTransaction.suggestion.category}` : ""}
            </h3>
            <p className="mt-1 text-sm text-muted">
              {selectedTransaction.suggestion.source === "saved_rule" ? "Saved merchant classification. Confirm the people for this transaction. Save the rule again to enable account-based attribution on future imports." : `Based on ${selectedTransaction.suggestion.supportingTransactionCount} of ${selectedTransaction.suggestion.matchingTransactionCount} previous transactions from this merchant. People follow this account, not previous purchases.`}
            </p>
          </div>
          <Button variant="secondary" onClick={acceptSuggestion}>Accept suggestion</Button>
        </section>
      ) : null}
      {children}
    </div>
  );
}
