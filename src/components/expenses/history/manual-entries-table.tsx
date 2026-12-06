import {
  formatAllocationSummary,
  formatExpenseAmount,
  formatManualEntryClassificationSummary,
} from "@/features/expenses/presentation";
import type { OneTimeManualEntryItem } from "@/features/manual-entries/types";
import { formatYearMonthLabel } from "@/lib/dates/months";

export function ManualEntriesTable({
  oneTimeManualEntries,
  showManualsTable,
  scopeMonth,
  selectedManualEntryId,
  justSavedManualEntryId,
  isDeleting,
  pendingDeleteId,
  onAdd,
  onSelect,
  onEdit,
  onRequestDelete,
}: {
  oneTimeManualEntries: OneTimeManualEntryItem[];
  showManualsTable: boolean;
  scopeMonth: string;
  selectedManualEntryId: string | null;
  justSavedManualEntryId: string | null;
  isDeleting: boolean;
  pendingDeleteId: string | null;
  onAdd: () => void;
  onSelect: (manualEntryId: string) => void;
  onEdit: (manualEntryId: string) => void;
  onRequestDelete: (manualEntryId: string) => void;
}) {
  return (
    <article className="card">
      <div className="home-card-header">
        <div>
          <h2>Cash and one-off entries</h2>
          <p className="muted-text">
            Not from a bank import. Expenses show in this month’s spending. Income shows
            in Reports under Income.
          </p>
        </div>
        <button className="button" type="button" onClick={onAdd}>
          Add expense or income
        </button>
      </div>

      {!showManualsTable ? (
        <p className="empty-state">
          Pick a month to see cash and one-off entries for that month, or add one now.
        </p>
      ) : null}

      {showManualsTable && oneTimeManualEntries.length === 0 ? (
        <p className="empty-state">
          Nothing added for {formatYearMonthLabel(scopeMonth)} yet. Cash, reimbursements,
          bonuses, and other items that never hit the bank go here — not in the imported
          table below.
        </p>
      ) : null}

      {showManualsTable && oneTimeManualEntries.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Title</th>
                <th>Kind</th>
                <th>Amount</th>
                <th>Classification</th>
                <th>Reporting</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {oneTimeManualEntries.map((entry) => (
                <tr
                  className={`table-row-interactive ${
                    selectedManualEntryId === entry.id ? "table-row-active" : ""
                  } ${justSavedManualEntryId === entry.id ? "table-row-just-saved" : ""}`.trim()}
                  data-manual-entry-id={entry.id}
                  key={entry.id}
                  onClick={() => onEdit(entry.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(entry.id);
                    }
                  }}
                  tabIndex={0}
                >
                  <td>{entry.eventDate}</td>
                  <td>
                    <strong>{entry.title}</strong>
                    <div className="table-note">{entry.payerMemberName ?? "Unassigned"}</div>
                  </td>
                  <td>{entry.eventKind}</td>
                  <td>{formatExpenseAmount(entry)}</td>
                  <td>
                    <span className="badge badge-neutral">
                      {formatManualEntryClassificationSummary(entry)}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        entry.allocation?.reportingMode === "allocated_period"
                          ? "badge-warning"
                          : "badge-neutral"
                      }`}
                    >
                      {formatAllocationSummary(entry.allocation)}
                    </span>
                  </td>
                  <td>
                    <div className="action-row">
                      <button
                        className="link-button"
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onEdit(entry.id);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="link-button"
                        disabled={isDeleting && pendingDeleteId === entry.id}
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onRequestDelete(entry.id);
                        }}
                      >
                        {isDeleting && pendingDeleteId === entry.id
                          ? "Deleting..."
                          : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </article>
  );
}
