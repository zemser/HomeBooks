import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import { formatMoneyDisplay } from "@/features/expenses/presentation";

import type { PreviewTransaction } from "./import-types";

export function PreviewRows({ rows }: { rows: PreviewTransaction[] }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Merchant</th>
            <th>Category</th>
            <th>Original</th>
            <th>Settlement</th>
            <th>Normalized</th>
            <th>Section</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((transaction, index) => {
            const currencyState = getCurrencyNormalizationDisplayState(transaction);

            return (
              <tr key={`${transaction.transactionDate}-${transaction.merchantRaw}-${index}`}>
                <td>{transaction.transactionDate}</td>
                <td>{transaction.merchantRaw}</td>
                <td>{transaction.category ?? "-"}</td>
                <td>
                  {formatMoneyDisplay(
                    transaction.originalAmount,
                    transaction.originalCurrency,
                    transaction.direction,
                  )}
                </td>
                <td>
                  {transaction.settlementAmount !== undefined
                    ? formatMoneyDisplay(
                        transaction.settlementAmount,
                        transaction.settlementCurrency ?? transaction.originalCurrency,
                        transaction.direction,
                      )
                    : "-"}
                </td>
                <td>
                  <div className="stack compact">
                    <span>
                      {transaction.valuationState === "pending" ? "Awaiting valuation" : formatMoneyDisplay(
                        transaction.normalizedAmount,
                        transaction.workspaceCurrency,
                      )}
                    </span>
                    {currencyState.label ? (
                      <>
                        <span
                          className={`badge ${
                            currencyState.tone === "warning" ? "badge-warning" : "badge-neutral"
                          }`}
                        >
                          {currencyState.label}
                        </span>
                        {currencyState.shortDescription ? (
                          <div className="table-note">{currencyState.shortDescription}</div>
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </td>
                <td>{transaction.statementSection ?? "-"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
