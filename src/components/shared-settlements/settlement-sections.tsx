"use client";

import type {
  SharedSettlementItem,
  SharedSettlementsPageData,
} from "@/features/shared-settlements/types";

import type { SettlementDraft } from "./settlement-drafts";
import { SettlementEditor } from "./settlement-editor";

export type SettlementStatusFilter = "all" | "open" | "settled" | "ignored";

type SettlementEditorListProps = {
  data: SharedSettlementsPageData;
  drafts: Record<string, SettlementDraft>;
  savingItemId: string | null;
  isSaving: boolean;
  onDraftChange: (expenseEventId: string, next: SettlementDraft) => void;
  onSave: (item: SharedSettlementItem) => void;
};

function SettlementEditorList({
  items,
  data,
  drafts,
  savingItemId,
  isSaving,
  onDraftChange,
  onSave,
}: SettlementEditorListProps & { items: SharedSettlementItem[] }) {
  return items.map((item) => (
    <SettlementEditor
      key={item.expenseEventId}
      data={data}
      item={item}
      draft={drafts[item.expenseEventId]}
      isSaving={isSaving && savingItemId === item.expenseEventId}
      onChange={(next) => onDraftChange(item.expenseEventId, next)}
      onSave={() => onSave(item)}
    />
  ));
}

export function NeedsSplitSetupSection(props: SettlementEditorListProps) {
  return (
    <section className="stack">
      <div className="page-actions">
        <div>
          <h2>Needs split setup</h2>
          <p className="muted-text">
            Only expenses marked Split this later appear here. Confirm payer and split
            rules for those opted-in shared rows.
          </p>
        </div>
      </div>

      {props.data.needsSplitSetup.length === 0 ? (
        <article className="card">
          <p className="empty-state">
            No expenses marked Split this later are waiting for split setup right now.
          </p>
        </article>
      ) : null}

      <SettlementEditorList {...props} items={props.data.needsSplitSetup} />
    </section>
  );
}

export function UntrackedSettledSection({
  items,
  savingItemId,
  onReopen,
}: {
  items: SharedSettlementsPageData["untrackedSettledExpenses"];
  savingItemId: string | null;
  onReopen: (item: SharedSettlementsPageData["untrackedSettledExpenses"][number]) => void;
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section className="stack">
      <h2>Settled expenses outside tracking</h2>
      <p className="muted-text">Reopen a split here to edit its source expense. It stays outside your open balance.</p>
      {items.map(item => (
        <article key={item.expenseEventId} className="card page-actions">
          <div><h3>{item.title}</h3><p className="muted-text">{item.eventDate}</p></div>
          <button className="button" type="button" disabled={savingItemId === item.expenseEventId}
            onClick={() => onReopen(item)}>
            Reopen split
          </button>
        </article>
      ))}
    </section>
  );
}

export function TrackedExpensesSection({
  items,
  statusFilter,
  onStatusFilterChange,
  ...props
}: SettlementEditorListProps & {
  items: SharedSettlementItem[];
  statusFilter: SettlementStatusFilter;
  onStatusFilterChange: (next: SettlementStatusFilter) => void;
}) {
  return (
    <section className="stack">
      <div className="page-actions">
        <div>
          <h2>Tracked shared expenses</h2>
          <p className="muted-text">
            Open items affect balances. Settled and ignored items stay visible for
            auditability.
          </p>
        </div>
        <label className="field">
          <span>Status filter</span>
          <select
            className="input"
            value={statusFilter}
            onChange={(event) =>
              onStatusFilterChange(event.target.value as SettlementStatusFilter)
            }
          >
            <option value="all">All</option>
            <option value="open">Open</option>
            <option value="settled">Settled</option>
            <option value="ignored">Ignored</option>
          </select>
        </label>
      </div>

      {items.length === 0 ? (
        <article className="card">
          <p className="empty-state">No tracked shared expenses match this filter.</p>
        </article>
      ) : null}

      <SettlementEditorList {...props} items={items} />
    </section>
  );
}
