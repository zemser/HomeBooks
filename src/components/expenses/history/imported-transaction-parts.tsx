import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import {
  formatAllocationSummary,
  formatClassificationSummary,
  formatDecisionSourceLabel,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import type { ExpenseTransactionItem } from "@/features/expenses/types";

export function TransactionMerchant({ transaction }: { transaction: ExpenseTransactionItem }) {
  const merchant = getTransactionMerchant(transaction);

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <strong className="font-semibold text-primary"><bdi>{merchant}</bdi></strong>
      {transaction.description.trim() !== merchant.trim() ? (
        <span className="text-xs text-muted"><bdi>{transaction.description}</bdi></span>
      ) : null}
    </div>
  );
}

export function CurrencyNormalizationBadge({ transaction }: { transaction: ExpenseTransactionItem }) {
  const state = getCurrencyNormalizationDisplayState(transaction);

  if (!state.label || !isReportableFxNormalizedSpend(transaction)) return null;

  return (
    <Badge size="sm" tone={state.tone === "warning" ? "warning" : "neutral"}>
      {state.label}
    </Badge>
  );
}

export function ClassificationBadge({ transaction }: { transaction: ExpenseTransactionItem }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <Badge size="sm" tone={transaction.classification ? "neutral" : "warning"}>
        {formatClassificationSummary(transaction.classification)}
      </Badge>
      {transaction.classification ? (
        <span className="text-xs text-muted">
          {formatDecisionSourceLabel(transaction.classification.decidedBy)}
        </span>
      ) : null}
    </div>
  );
}

export function ReportingPeriodBadge({ transaction }: { transaction: ExpenseTransactionItem }) {
  return (
    <Badge
      size="sm"
      tone={transaction.allocation?.reportingMode === "allocated_period" ? "warning" : "neutral"}
    >
      {formatAllocationSummary(transaction.allocation)}
    </Badge>
  );
}

export function TransactionActions({
  transaction,
  isSelected,
  openAllocationEditor,
  openClassificationEditor,
}: {
  transaction: ExpenseTransactionItem;
  isSelected: boolean;
  openAllocationEditor: (transactionId: string) => void;
  openClassificationEditor: (transactionId: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1 lg:flex-col lg:items-start">
      <Button variant="ghost" size="sm" className="text-accent-text" onClick={() => openAllocationEditor(transaction.id)}>
        {isSelected ? "Adjusting period" : "Adjust period"}
      </Button>
      <Button variant="ghost" size="sm" className="text-accent-text" onClick={() => openClassificationEditor(transaction.id)}>
        {transaction.classification ? "Correct this transaction" : "Classify"}
      </Button>
      {transaction.classification?.decidedBy === "rule" ? (
        <ButtonLink
          variant="ghost"
          size="sm"
          className="text-accent-text"
          href={`/transactions/review?transactionId=${encodeURIComponent(transaction.id)}`}
        >
          Inspect or stop rule
        </ButtonLink>
      ) : null}
    </div>
  );
}
