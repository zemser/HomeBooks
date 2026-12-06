import { formatExpenseAmount, getTransactionMerchant } from "@/features/expenses/presentation";
import type { ExpenseTransactionItem } from "@/features/expenses/types";

export function ReviewBatchPanel({
  markedPreview,
  markedRemainder,
  bulkFields,
}: {
  markedPreview: ExpenseTransactionItem[];
  markedRemainder: number;
  bulkFields: React.ReactNode;
}) {
  return (
    <div className="stack">
      {markedPreview.length > 0 ? (
        <ul className="review-batch-preview">
          {markedPreview.map((transaction) => (
            <li key={transaction.id}>
              <span>{getTransactionMerchant(transaction)}</span>
              <span>
                {formatExpenseAmount(transaction)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {markedRemainder > 0 ? <p className="helper-text">{markedRemainder} more</p> : null}
      {bulkFields}
    </div>
  );
}
