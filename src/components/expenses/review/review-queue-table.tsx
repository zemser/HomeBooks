import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import {
  formatClassificationTypeLabel,
  formatExpenseAmount,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import type { ExpenseTransactionItem } from "@/features/expenses/types";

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
    <div className="table-wrap review-table-wrap">
      <table className={`data-table review-table${showSourceColumn ? " has-source" : ""}`}>
        <thead>
          <tr>
            <th className="checkbox-cell">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleAllVisible}
                aria-label="Mark all visible rows for batch"
              />
            </th>
            <th>Date</th>
            <th>Merchant</th>
            <th>Amount</th>
            {showSourceColumn ? <th>Source</th> : null}
          </tr>
        </thead>
        <tbody>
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
              <tr
                className={`table-row-interactive${isCurrent ? " table-row-active" : ""}${isMarked ? " table-row-checked" : ""}`}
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
                <td className="checkbox-cell" data-label="Mark">
                  <input
                    type="checkbox"
                    checked={isMarked}
                    onClick={(event) => event.stopPropagation()}
                    onChange={() => toggleSelectedTransaction(transaction.id)}
                    aria-label={`Mark ${merchant} for batch`}
                  />
                </td>
                <td data-label="Date">{transaction.transactionDate}</td>
                <td data-label="Merchant">
                  <div className="review-merchant-line">
                    <strong>{merchant}</strong>
                    {transaction.suggestion ? (
                      <span
                        className={`review-suggestion-pill ${transaction.suggestion.confidence}`}
                        aria-label={`Suggested classification: ${formatClassificationTypeLabel(transaction.suggestion.classificationType)}${
                          transaction.suggestion.category ? `, ${transaction.suggestion.category}` : ""
                        }`}
                      >
                        Suggested
                      </span>
                    ) : null}
                  </div>
                  {showDescription ? <div className="table-note">{description}</div> : null}
                </td>
                <td data-label="Amount">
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
                {showSourceColumn ? (
                  <td data-label="Source">
                    <strong>{transaction.importSourceName ?? "Unknown"}</strong>
                    <div className="table-note">{transaction.accountDisplayName}</div>
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
