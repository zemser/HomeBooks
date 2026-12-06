import { ImportSourceCell } from "@/components/shared/import-source-cell";
import { EmptyState } from "@/components/ui/empty-state";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { MoneyAmount } from "@/components/ui/money-amount";
import { cn } from "@/lib/cn";
import { formatExpenseAmount, formatMoneyDisplay } from "@/features/expenses/presentation";
import { historyMonthIsUnscoped } from "@/features/expenses/history-query";
import type { ExpenseTransactionItem, ExpensesPageData } from "@/features/expenses/types";
import { formatYearMonthLabel } from "@/lib/dates/months";

import { AllocationBadge } from "./allocation-badge";
import {
  ClassificationBadge,
  CurrencyNormalizationBadge,
  TransactionActions,
  TransactionMerchant,
} from "./imported-transaction-parts";
import type { HistoryEditorsState } from "./use-history-editors";
import type { HistoryQueryState } from "./use-history-query";

function describeEmptyImportedTransactions(scope: ExpensesPageData["scope"]) {
  if (!scope.hasImportedTransactions) {
    return "No imported transactions yet. Save an import first and they will show up here.";
  }
  if (scope.totalCount === 0) {
    return historyMonthIsUnscoped(scope.month)
      ? "No imported transactions in all months yet."
      : `No imported transactions in ${formatYearMonthLabel(scope.month)} yet.`;
  }
  return "No imported rows match the current search or filters.";
}

function OriginalAmounts({ transaction }: { transaction: ExpenseTransactionItem }) {
  return (
    <div className="flex flex-col text-xs text-muted lg:items-end">
      <span className="whitespace-nowrap">
        Original{" "}
        <MoneyAmount
          className="text-muted"
          formatted={formatMoneyDisplay(
            transaction.originalAmount,
            transaction.originalCurrency,
            transaction.direction,
          )}
        />
      </span>
      <span className="whitespace-nowrap">
        Settlement{" "}
        <MoneyAmount
          className="text-muted"
          formatted={formatMoneyDisplay(
            transaction.settlementAmount,
            transaction.settlementCurrency,
            transaction.direction,
          )}
        />
      </span>
    </div>
  );
}

export function ImportedTransactionsTable({
  query,
  editors,
}: {
  query: HistoryQueryState;
  editors: Pick<HistoryEditorsState, "openAllocationEditor" | "openClassificationEditor">;
}) {
  const { transactions, scope, selectedTransactionId } = query;
  const { openAllocationEditor, openClassificationEditor } = editors;

  if (transactions.length === 0) {
    return (
      <EmptyState
        variant="plain"
        headingLevel="h3"
        title={describeEmptyImportedTransactions(scope)}
        className="py-10"
      />
    );
  }

  return (
    <>
      <DataTable
        borderless
        className="hidden lg:block"
        ariaLabel="Imported transactions"
        minWidthClassName="min-w-[44rem]"
        tableClassName="[&_td]:px-3 [&_th]:px-3 [&_td]:align-top"
      >
        <DataTableHeader>
          <tr>
            <DataTableHead className="text-start">Date</DataTableHead>
            <DataTableHead className="text-start">Merchant</DataTableHead>
            <DataTableHead numeric>Amount</DataTableHead>
            <DataTableHead className="text-start">Account</DataTableHead>
            <DataTableHead className="text-start">Classification</DataTableHead>
            <DataTableHead>
              <span className="sr-only">Actions</span>
            </DataTableHead>
          </tr>
        </DataTableHeader>
        <DataTableBody>
          {transactions.map((transaction) => {
            const isSelected = selectedTransactionId === transaction.id;

            return (
              <DataTableRow
                key={transaction.id}
                selected={isSelected}
                data-transaction-id={transaction.id}
              >
                <DataTableCell className="whitespace-nowrap tabular-nums-lining">
                  {transaction.transactionDate}
                </DataTableCell>
                <DataTableCell className="max-w-56">
                  <TransactionMerchant transaction={transaction} />
                </DataTableCell>
                <DataTableCell numeric>
                  <div className="flex flex-col items-end gap-1">
                    <MoneyAmount className="font-semibold" formatted={formatExpenseAmount(transaction)} />
                    <CurrencyNormalizationBadge transaction={transaction} />
                    <OriginalAmounts transaction={transaction} />
                  </div>
                </DataTableCell>
                <DataTableCell className="max-w-48">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="block truncate" title={transaction.accountDisplayName}>
                      <bdi>{transaction.accountDisplayName}</bdi>
                    </span>
                    <ImportSourceCell
                      sourceName={transaction.importSourceName}
                      filename={transaction.importOriginalFilename}
                    />
                  </div>
                </DataTableCell>
                <DataTableCell>
                  <div className="flex flex-col items-start gap-1.5">
                    <ClassificationBadge transaction={transaction} />
                    <AllocationBadge allocation={transaction.allocation} />
                  </div>
                </DataTableCell>
                <DataTableCell>
                  <TransactionActions
                    transaction={transaction}
                    isSelected={isSelected}
                    openAllocationEditor={openAllocationEditor}
                    openClassificationEditor={openClassificationEditor}
                  />
                </DataTableCell>
              </DataTableRow>
            );
          })}
        </DataTableBody>
      </DataTable>

      <ul
        className="flex flex-col divide-y divide-default overflow-hidden rounded-xl border border-default lg:hidden"
        aria-label="Imported transactions"
      >
        {transactions.map((transaction) => {
          const isSelected = selectedTransactionId === transaction.id;

          return (
            <li
              key={transaction.id}
              data-transaction-id={transaction.id}
              data-selected={isSelected || undefined}
              className={cn("flex flex-col gap-3 p-4", isSelected && "bg-accent-soft/50")}
            >
              <div className="flex items-start justify-between gap-3">
                <TransactionMerchant transaction={transaction} />
                <MoneyAmount
                  className="shrink-0 font-semibold"
                  formatted={formatExpenseAmount(transaction)}
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                <span className="tabular-nums-lining">{transaction.transactionDate}</span>
                <span dir="auto" title={transaction.accountDisplayName}>
                  {transaction.accountDisplayName}
                </span>
              </div>
              <OriginalAmounts transaction={transaction} />
              <div className="flex flex-wrap items-start gap-2">
                <ClassificationBadge transaction={transaction} />
                <AllocationBadge allocation={transaction.allocation} />
                <CurrencyNormalizationBadge transaction={transaction} />
              </div>
              <ImportSourceCell
                sourceName={transaction.importSourceName}
                filename={transaction.importOriginalFilename}
              />
              <TransactionActions
                transaction={transaction}
                isSelected={isSelected}
                openAllocationEditor={openAllocationEditor}
                openClassificationEditor={openClassificationEditor}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
