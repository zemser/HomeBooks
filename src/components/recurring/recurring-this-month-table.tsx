import {
  formatClassificationTypeLabel,
  formatMoneyDisplay,
} from "@/features/expenses/presentation";
import type { GeneratedManualEntryItem } from "@/features/recurring/types";
import { currentMonthString, monthLabel } from "@/features/recurring/utils";

export function RecurringThisMonthTable({
  generatedEntries,
}: {
  generatedEntries: GeneratedManualEntryItem[] | undefined;
}) {
  return (
        <article className="card recurring-generated-section">
          <h2>This month</h2>
          <p className="muted-text">
            A compact preview of what recurring rules add to this month&apos;s reports.
          </p>
          <div className="stack compact">
            <div className="stack compact">
              <h3>{monthLabel(currentMonthString())} entries</h3>
              {generatedEntries?.length ? (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Title</th>
                        <th>Kind</th>
                        <th>Amount</th>
                        <th>Classification</th>
                        <th>Payer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {generatedEntries.map((entry) => (
                        <tr key={entry.id}>
                          <td>{monthLabel(entry.eventDate)}</td>
                          <td>{entry.title}</td>
                          <td>{entry.eventKind}</td>
                          <td>
                            {entry.valuationState === "pending" ? `${formatMoneyDisplay(entry.originalAmount, entry.originalCurrency)} awaiting conversion` : formatMoneyDisplay(
                              entry.normalizedAmount,
                              entry.workspaceCurrency,
                            )}
                          </td>
                          <td>
                            {formatClassificationTypeLabel(entry.classificationType)}
                            {entry.category ? (
                              <div className="table-note">{entry.category}</div>
                            ) : null}
                          </td>
                          <td>{entry.payerMemberName ?? "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="empty-state">
                  No recurring rows are active for {monthLabel(currentMonthString())} yet.
                </p>
              )}
            </div>
          </div>
        </article>
  );
}
