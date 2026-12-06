import { ChevronDown } from "lucide-react";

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
import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import { formatMoneyDisplay } from "@/features/expenses/presentation";

import type { PreviewTransaction } from "./import-types";

const PREVIEW_ROW_LIMIT = 5;

export function StatementPreviewRows({ rows }: { rows: PreviewTransaction[] }) {
  return (
    <>
      <PreviewRowsTable ariaLabel="Statement preview" rows={rows.slice(0, PREVIEW_ROW_LIMIT)} />
      {rows.length > PREVIEW_ROW_LIMIT ? (
        <details className="group min-w-0 rounded-xl border border-default bg-surface shadow-card">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-primary outline-none hover:bg-subtle/60 focus-visible:ring-2 focus-visible:ring-accent-primary/40 [&::-webkit-details-marker]:hidden">
            <span>Show the other {rows.length - PREVIEW_ROW_LIMIT} rows</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
          </summary>
          <div className="border-t border-default">
            <PreviewRowsTable
              borderless
              ariaLabel="Remaining statement rows"
              rows={rows.slice(PREVIEW_ROW_LIMIT)}
            />
          </div>
        </details>
      ) : null}
    </>
  );
}

function PreviewRowsTable({
  rows,
  ariaLabel,
  borderless = false,
}: {
  rows: PreviewTransaction[];
  ariaLabel: string;
  borderless?: boolean;
}) {
  return (
    <DataTable ariaLabel={ariaLabel} borderless={borderless} minWidthClassName="min-w-[52rem]">
      <DataTableHeader>
        <tr>
          <DataTableHead className="text-start">Date</DataTableHead>
          <DataTableHead className="text-start">Merchant</DataTableHead>
          <DataTableHead className="text-start">Category</DataTableHead>
          <DataTableHead numeric>Original</DataTableHead>
          <DataTableHead numeric>Settlement</DataTableHead>
          <DataTableHead numeric>Normalized</DataTableHead>
          <DataTableHead className="text-start">Section</DataTableHead>
        </tr>
      </DataTableHeader>
      <DataTableBody>
        {rows.map((transaction, index) => {
          const currencyState = getCurrencyNormalizationDisplayState(transaction);

          return (
            <DataTableRow key={`${transaction.transactionDate}-${transaction.merchantRaw}-${index}`}>
              <DataTableCell className="whitespace-nowrap tabular-nums-lining">
                <span dir="ltr">{transaction.transactionDate}</span>
              </DataTableCell>
              <DataTableCell className="max-w-64">
                <span className="block truncate font-medium" title={transaction.merchantRaw}>
                  <span dir="auto">{transaction.merchantRaw}</span>
                </span>
              </DataTableCell>
              <DataTableCell className="text-muted">
                <span dir="auto">{transaction.category ?? "-"}</span>
              </DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap">
                <MoneyAmount
                  formatted={formatMoneyDisplay(
                    transaction.originalAmount,
                    transaction.originalCurrency,
                    transaction.direction,
                  )}
                />
              </DataTableCell>
              <DataTableCell numeric className="whitespace-nowrap">
                {transaction.settlementAmount !== undefined ? (
                  <MoneyAmount
                    formatted={formatMoneyDisplay(
                      transaction.settlementAmount,
                      transaction.settlementCurrency ?? transaction.originalCurrency,
                      transaction.direction,
                    )}
                  />
                ) : (
                  <span className="text-muted">-</span>
                )}
              </DataTableCell>
              <DataTableCell numeric>
                <div className="flex flex-col items-end gap-1">
                  {transaction.valuationState === "pending" ? (
                    <span className="whitespace-nowrap text-muted">Awaiting valuation</span>
                  ) : (
                    <MoneyAmount
                      className="whitespace-nowrap"
                      formatted={formatMoneyDisplay(
                        transaction.normalizedAmount,
                        transaction.workspaceCurrency,
                      )}
                    />
                  )}
                  {currencyState.label ? (
                    <Badge tone={currencyState.tone === "warning" ? "warning" : "neutral"} size="sm">
                      {currencyState.label}
                    </Badge>
                  ) : null}
                  {currencyState.label && currencyState.shortDescription ? (
                    <span className="max-w-48 text-xs leading-snug text-muted">
                      {currencyState.shortDescription}
                    </span>
                  ) : null}
                </div>
              </DataTableCell>
              <DataTableCell className="text-muted">
                <span dir="auto">{transaction.statementSection ?? "-"}</span>
              </DataTableCell>
            </DataTableRow>
          );
        })}
      </DataTableBody>
    </DataTable>
  );
}
