import { Card } from "@/components/ui/card";
import {
  formatExpenseAmount,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import type { ExpenseTransactionItem } from "@/features/expenses/types";

export function TransactionSummary({ transaction }: { transaction: ExpenseTransactionItem }) {
  return (
    <Card as="div" variant="subtle" padding="sm" className="flex flex-col gap-0.5">
      <strong className="text-sm font-semibold text-primary">
        <bdi>{getTransactionMerchant(transaction)}</bdi>
      </strong>
      <span className="text-sm text-muted tabular-nums-lining">
        {transaction.transactionDate} · {formatExpenseAmount(transaction)}
      </span>
    </Card>
  );
}
