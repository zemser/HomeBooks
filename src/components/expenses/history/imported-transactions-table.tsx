import Link from "next/link";

import { ImportSourceCell } from "@/components/shared/import-source-cell";
import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import {
  formatAllocationSummary,
  formatClassificationSummary,
  formatDecisionSourceLabel,
  formatExpenseAmount,
  formatMoneyDisplay,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import { historyMonthIsUnscoped } from "@/features/expenses/history-query";
import type { ExpenseTransactionItem, ExpensesPageData } from "@/features/expenses/types";
import { formatYearMonthLabel } from "@/lib/dates/months";

export function ImportedTransactionsTable({
  transactions,
  scope,
  selectedTransactionId,
  openAllocationEditor,
  openClassificationEditor,
}: {
  transactions: ExpenseTransactionItem[];
  scope: ExpensesPageData["scope"];
  selectedTransactionId: string | null;
  openAllocationEditor: (transactionId: string) => void;
  openClassificationEditor: (transactionId: string) => void;
}) {
  const visibleTransactions = transactions;

  return (
    <>
      {transactions.length === 0 ? (
        <p className="empty-state">
          {!scope.hasImportedTransactions
            ? "No imported transactions yet. Save an import first and they will show up here."
            : scope.totalCount === 0
              ? historyMonthIsUnscoped(scope.month)
                ? "No imported transactions in all months yet."
                : `No imported transactions in ${formatYearMonthLabel(scope.month)} yet.`
              : "No imported rows match the current search or filters."}
        </p>
      ) : null}

      {visibleTransactions.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Merchant</th>
                <th>Original</th>
                <th>Settlement</th>
                <th>Normalized</th>
                <th>Account</th>
                <th>Import</th>
                <th>Classification</th>
                <th>Reporting period</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visibleTransactions.map((transaction) => {
                const transactionCurrencyState =
                  getCurrencyNormalizationDisplayState(transaction);

                return (
                  <tr
                    className={
                      selectedTransactionId === transaction.id ? "table-row-active" : undefined
                    }
                    key={transaction.id}
                  >
                    <td>{transaction.transactionDate}</td>
                    <td>
                      <strong>{getTransactionMerchant(transaction)}</strong>
                      {transaction.description.trim() !== getTransactionMerchant(transaction).trim() ? (
                        <div className="table-note">{transaction.description}</div>
                      ) : null}
                    </td>
                    <td>
                      {formatMoneyDisplay(
                        transaction.originalAmount,
                        transaction.originalCurrency,
                        transaction.direction,
                      )}
                    </td>
                    <td>
                      {formatMoneyDisplay(
                        transaction.settlementAmount,
                        transaction.settlementCurrency,
                        transaction.direction,
                      )}
                    </td>
                    <td>
                      <div className="stack compact">
                        <span>
                          {formatExpenseAmount(transaction)}
                        </span>
                        {transactionCurrencyState.label && isReportableFxNormalizedSpend(transaction) ? (
                          <span
                            className={`badge ${
                              transactionCurrencyState.tone === "warning"
                                ? "badge-warning"
                                : "badge-neutral"
                            }`}
                          >
                            {transactionCurrencyState.label}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <span
                        className="table-primary-text"
                        title={transaction.accountDisplayName}
                      >
                        {transaction.accountDisplayName}
                      </span>
                    </td>
                    <td>
                      <ImportSourceCell
                        sourceName={transaction.importSourceName}
                        filename={transaction.importOriginalFilename}
                      />
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          transaction.classification ? "badge-neutral" : "badge-warning"
                        }`}
                      >
                        {formatClassificationSummary(transaction.classification)}
                      </span>
                      {transaction.classification ? (
                        <div className="table-note">
                          {formatDecisionSourceLabel(transaction.classification.decidedBy)}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          transaction.allocation?.reportingMode === "allocated_period"
                            ? "badge-warning"
                            : "badge-neutral"
                        }`}
                      >
                        {formatAllocationSummary(transaction.allocation)}
                      </span>
                    </td>
                    <td>
                      <div className="action-row">
                        <button
                          className="link-button"
                          type="button"
                          onClick={() => openAllocationEditor(transaction.id)}
                        >
                          {selectedTransactionId === transaction.id
                            ? "Adjusting period"
                            : "Adjust period"}
                        </button>
                        <button
                          className="link-button"
                          type="button"
                          onClick={() => openClassificationEditor(transaction.id)}
                        >
                          {transaction.classification ? "Correct this transaction" : "Classify"}
                        </button>
                        {transaction.classification?.decidedBy === "rule" ? (
                          <Link className="link-button" href={`/transactions/review?transactionId=${encodeURIComponent(transaction.id)}`}>Inspect or stop rule</Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
