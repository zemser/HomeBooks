"use client";

import { formatMoneyDisplay } from "@/features/expenses/presentation";
import { formatSourceKind } from "@/features/reporting/presentation";
import type {
  SharedSettlementItem,
  SharedSettlementsPageData,
  SharedSplitMode,
} from "@/features/shared-settlements/types";

import type { SettlementDraft } from "./settlement-drafts";

export function SettlementEditor({
  data,
  item,
  draft,
  isSaving,
  onChange,
  onSave,
}: {
  data: SharedSettlementsPageData;
  item: SharedSettlementItem;
  draft: SettlementDraft;
  isSaving: boolean;
  onChange: (next: SettlementDraft) => void;
  onSave: () => void;
}) {
  const settled = item.splitState?.settlementStatus === "settled";
  return (
    <article className="card stack compact">
      <div className="page-actions">
        <div>
          <h3>{item.title}</h3>
          <p className="muted-text">
            {item.eventDate} · {formatSourceKind(item.sourceKind)} ·{" "}
            {formatMoneyDisplay(item.totalAmount, item.workspaceCurrency)}
          </p>
          {item.category ? <p className="helper-text">Category: {item.category}</p> : null}
          {item.splitState && item.settlementImpact ? (
            <p className="helper-text">
              Current impact: {item.settlementImpact.fromMemberName} owes{" "}
              {item.settlementImpact.toMemberName}{" "}
              {formatMoneyDisplay(item.settlementImpact.amount, item.workspaceCurrency)}
            </p>
          ) : null}
        </div>
        <span className={`badge ${item.splitState ? "badge-neutral" : "badge-warning"}`}>
          {item.splitState ? item.splitState.settlementStatus : "Needs split setup"}
        </span>
      </div>

      <div className="two-up">
        <label className="field">
          <span>Payer</span>
          <select
            className="input"
            disabled={settled}
            value={draft.payerMemberId}
            onChange={(event) =>
              onChange({
                ...draft,
                payerMemberId: event.target.value,
              })
            }
          >
            {data.activeMembers.map((member) => (
              <option key={member.id} value={member.id}>
                {member.displayName}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Settlement status</span>
          <select
            className="input"
            disabled={settled}
            value={draft.settlementStatus}
            onChange={(event) =>
              onChange({
                ...draft,
                settlementStatus: event.target.value as SettlementDraft["settlementStatus"],
              })
            }
          >
            <option value="open">Open</option>
            <option value="settled">Settled</option>
            <option value="ignored">Ignored</option>
          </select>
        </label>
      </div>

      <div className="two-up">
        <label className="field">
          <span>Split mode</span>
          <select
            className="input"
            disabled={settled}
            value={draft.splitMode}
            onChange={(event) =>
              onChange({
                ...draft,
                splitMode: event.target.value as SharedSplitMode,
              })
            }
          >
            <option value="equal">Equal</option>
            <option value="percentage">Percentage</option>
            <option value="fixed">Fixed</option>
          </select>
        </label>
      </div>

      {draft.splitMode === "equal" ? (
        <p className="helper-text">
          Equal mode uses both active members and splits the event total 50/50 with
          6-decimal reconciliation.
        </p>
      ) : null}

      {draft.splitMode === "percentage" ? (
        <div className="two-up">
          {data.activeMembers.map((member) => (
            <label className="field" key={member.id}>
              <span>{member.displayName} basis points</span>
              <input
                className="input"
                inputMode="numeric"
                disabled={settled}
                value={draft.percentageByMemberId[member.id] ?? "0"}
                onChange={(event) =>
                  onChange({
                    ...draft,
                    percentageByMemberId: {
                      ...draft.percentageByMemberId,
                      [member.id]: event.target.value,
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
      ) : null}

      {draft.splitMode === "fixed" ? (
        <div className="two-up">
          {data.activeMembers.map((member) => (
            <label className="field" key={member.id}>
              <span>{member.displayName} amount</span>
              <input
                className="input"
                inputMode="decimal"
                disabled={settled}
                value={draft.fixedByMemberId[member.id] ?? "0"}
                onChange={(event) =>
                  onChange({
                    ...draft,
                    fixedByMemberId: {
                      ...draft.fixedByMemberId,
                      [member.id]: event.target.value,
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
      ) : null}

      {item.shareBreakdown.length > 0 ? (
        <div className="meta-grid">
          {item.shareBreakdown.map((share) => (
            <div key={share.memberId}>
              <strong>{share.memberName}</strong>
              <p>{formatMoneyDisplay(share.amount, item.workspaceCurrency)}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="action-row">
        <button className="button" type="button" disabled={isSaving} onClick={onSave}>
          {isSaving ? "Saving..." : settled ? "Reopen split" : item.splitState ? "Update split" : "Start tracking"}
        </button>
      </div>
    </article>
  );
}
