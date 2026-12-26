import { formatClassificationTypeLabel } from "@/features/expenses/presentation";
import type { RecurringEntryItem } from "@/features/recurring/types";

import { recurringCardAmountLine } from "./recurring-version-utils";

export function RecurringRuleList({
  entries,
  selectedEntryId,
  isLoading,
  onAddRule,
  onSelectRule,
}: {
  entries: RecurringEntryItem[] | undefined;
  selectedEntryId: string | null;
  isLoading: boolean;
  onAddRule: () => void;
  onSelectRule: (entryId: string) => void;
}) {
  return (
        <article className="card">
          <div className="page-actions recurring-list-header">
            <button className="button" type="button" onClick={onAddRule}>
              Add recurring rule
            </button>
          </div>
          {isLoading ? <p className="status">Loading recurring entries...</p> : null}
          {!isLoading && !entries?.length ? (
            <p className="empty-state">
              No recurring rules exist yet. Create the first rent, salary, or repeating
              shared item above.
            </p>
          ) : null}

          <div className="stack compact">
            {entries?.map((entry) => {
              const amountLine = recurringCardAmountLine(entry);

              return (
                <button
                  className={`selector-card ${selectedEntryId === entry.id ? "selector-card-active" : ""}`}
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectRule(entry.id)}
                >
                  <div className="selector-card-header">
                    <strong>{entry.title}</strong>
                    <span className={`badge ${entry.active ? "badge-neutral" : "badge-warning"}`}>
                      {entry.active ? "Active" : "Paused"}
                    </span>
                  </div>
                  <p className="table-note">
                    {entry.eventKind} / {formatClassificationTypeLabel(entry.classificationType)}
                    {entry.category ? ` / ${entry.category}` : ""}
                  </p>
                  {amountLine ? <p className="table-note">{amountLine}</p> : null}
                </button>
              );
            })}
          </div>
        </article>
  );
}
