import { AllocationBadge } from "@/components/expenses/history/allocation-badge";
import { Badge } from "@/components/ui/badge";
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
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import {
  formatClassificationTypeLabel,
  formatExpenseAmount,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import type { ExpenseTransactionItem } from "@/features/expenses/types";

import { ReviewCheckbox } from "./review-checkbox";

const reviewCellClass =
  "border-b border-default px-3 align-top last:pe-4 review-narrow:grid review-narrow:grid-cols-[5.5rem_minmax(0,1fr)] review-narrow:gap-3 review-narrow:border-0 review-narrow:px-[0.35rem] review-narrow:py-[0.45rem] review-narrow:before:text-xs review-narrow:before:font-semibold review-narrow:before:text-muted review-narrow:before:content-[attr(data-label)]";

export function ReviewQueueTable({
  visibleQueue,
  showSourceColumn,
  allVisibleSelected,
  selectedTransactionId,
  selectedIds,
  toggleAllVisible,
  setSelectedTransactionId,
  toggleSelectedTransaction,
}: {
  visibleQueue: ExpenseTransactionItem[];
  showSourceColumn: boolean;
  allVisibleSelected: boolean;
  selectedTransactionId: string | null;
  selectedIds: string[];
  toggleAllVisible: () => void;
  setSelectedTransactionId: (transactionId: string) => void;
  toggleSelectedTransaction: (transactionId: string) => void;
}) {
  return (
    <DataTable
      borderless
      className="review-table-wrap -mx-4 w-auto in-[.review-workspace-locked]:min-h-0 in-[.review-workspace-locked]:flex-[0_1_auto] in-[.review-workspace-locked]:overflow-auto in-[.review-workspace-locked]:overscroll-contain in-[.review-workspace-locked]:scroll-pt-12 review-narrow:mx-0 review-narrow:overflow-visible"
      tableClassName={cn(
        "review-table border-separate border-spacing-0 tabular-nums review-narrow:block",
        showSourceColumn ? "min-w-[48rem] review-narrow:min-w-0" : "min-w-0",
      )}
    >
      <DataTableHeader className="border-b-0 bg-transparent review-narrow:sr-only [&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:border-b [&_th]:border-default [&_th]:bg-subtle [&_th:first-child]:ps-4 [&_th:last-child]:pe-4">
        <tr>
          <DataTableHead className="w-10 px-3 text-start">
            <ReviewCheckbox
              checked={allVisibleSelected}
              onChange={toggleAllVisible}
              aria-label="Mark all visible rows for batch"
            />
          </DataTableHead>
          <DataTableHead className="px-3 text-start">Date</DataTableHead>
          <DataTableHead className="px-3 text-start">Merchant</DataTableHead>
          <DataTableHead className="px-3 text-start">Amount</DataTableHead>
          {showSourceColumn ? <DataTableHead className="px-3 text-start">Source</DataTableHead> : null}
        </tr>
      </DataTableHeader>
      <DataTableBody className="review-narrow:grid review-narrow:gap-3 review-narrow:bg-transparent">
        {visibleQueue.map((transaction) => {
          const transactionCurrencyState =
            getCurrencyNormalizationDisplayState(transaction);
          const merchant = getTransactionMerchant(transaction);
          const description = transaction.description.trim();
          const showDescription =
            description.length > 0 && description.toLowerCase() !== merchant.trim().toLowerCase();
          const isCurrent = selectedTransactionId === transaction.id;
          const isMarked = selectedIds.includes(transaction.id);

          return (
            <DataTableRow
              interactive
              selected={isCurrent}
              className={cn(
                "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary/40",
                "review-narrow:relative review-narrow:block review-narrow:rounded-2xl review-narrow:border review-narrow:bg-surface review-narrow:p-[0.9rem] review-narrow:last:border-b",
                isMarked && "table-row-checked bg-accent-soft/25",
                isCurrent && "table-row-active bg-accent-soft/60 shadow-[inset_4px_0_0_var(--accent-primary)] review-narrow:border-accent-primary",
              )}
              data-review-transaction-id={transaction.id}
              tabIndex={isCurrent ? 0 : -1}
              aria-current={isCurrent ? "true" : undefined}
              onClick={() => setSelectedTransactionId(transaction.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelectedTransactionId(transaction.id);
                }
              }}
              key={transaction.id}
            >
              <DataTableCell
                className={cn(reviewCellClass, "w-10 ps-4 review-narrow:absolute review-narrow:end-3 review-narrow:top-3 review-narrow:block review-narrow:w-auto review-narrow:p-0 review-narrow:before:content-none")}
                data-label="Mark"
              >
                <ReviewCheckbox
                  checked={isMarked}
                  onClick={(event) => event.stopPropagation()}
                  onChange={() => toggleSelectedTransaction(transaction.id)}
                  aria-label={`Mark ${merchant} for batch`}
                />
              </DataTableCell>
              <DataTableCell className={cn(reviewCellClass, "whitespace-nowrap")} data-label="Date">
                {transaction.transactionDate}
              </DataTableCell>
              <DataTableCell className={cn(reviewCellClass, "review-narrow:pe-10")} data-label="Merchant">
                <div className="flex flex-wrap items-center gap-1.5">
                  <strong className="font-semibold text-primary"><bdi>{merchant}</bdi></strong>
                  {transaction.suggestion ? (
                    <Badge
                      tone={transaction.suggestion.confidence === "strong" ? "brand" : "neutral"}
                      size="sm"
                      aria-label={`Suggested classification: ${formatClassificationTypeLabel(transaction.suggestion.classificationType)}${
                        transaction.suggestion.category ? `, ${transaction.suggestion.category}` : ""
                      }`}
                    >
                      Suggested
                    </Badge>
                  ) : null}
                </div>
                {showDescription ? <p className="mt-0.5 text-xs text-muted"><bdi>{description}</bdi></p> : null}
              </DataTableCell>
              <DataTableCell className={reviewCellClass} data-label="Amount">
                <div className="flex flex-col items-start gap-1">
                  <MoneyAmount formatted={formatExpenseAmount(transaction)} />
                  {transactionCurrencyState.label && isReportableFxNormalizedSpend(transaction) ? (
                    <Badge
                      tone={transactionCurrencyState.tone === "warning" ? "warning" : "neutral"}
                      size="sm"
                    >
                      {transactionCurrencyState.label}
                    </Badge>
                  ) : null}
                  {transaction.allocation?.reportingMode === "allocated_period" ? (
                    <AllocationBadge allocation={transaction.allocation} />
                  ) : null}
                </div>
              </DataTableCell>
              {showSourceColumn ? (
                <DataTableCell className={reviewCellClass} data-label="Source">
                  <strong className="font-semibold text-primary">{transaction.importSourceName ?? "Unknown"}</strong>
                  <p className="mt-0.5 text-xs text-muted"><bdi>{transaction.accountDisplayName}</bdi></p>
                </DataTableCell>
              ) : null}
            </DataTableRow>
          );
        })}
      </DataTableBody>
    </DataTable>
  );
}
