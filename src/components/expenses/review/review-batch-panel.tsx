import { MoneyAmount } from "@/components/ui/money-amount";
import { FieldDescription } from "@/components/ui/field";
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
    <div className="flex flex-col gap-4">
      {markedPreview.length > 0 ? (
        <ul className="review-batch-preview m-0 grid list-none gap-1.5 p-0 text-sm">
          {markedPreview.map((transaction) => (
            <li className="flex items-baseline justify-between gap-4" key={transaction.id}>
              <span className="min-w-0 truncate text-primary"><bdi>{getTransactionMerchant(transaction)}</bdi></span>
              <MoneyAmount className="whitespace-nowrap" formatted={formatExpenseAmount(transaction)} />
            </li>
          ))}
        </ul>
      ) : null}
      {markedRemainder > 0 ? <FieldDescription>{markedRemainder} more</FieldDescription> : null}
      {bulkFields}
    </div>
  );
}
