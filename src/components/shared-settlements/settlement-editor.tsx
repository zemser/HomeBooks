"use client";

import { useId } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyAmount } from "@/components/ui/money-amount";
import { Select } from "@/components/ui/select";
import { formatMoneyDisplay } from "@/features/expenses/presentation";
import { formatSourceKind } from "@/features/reporting/presentation";
import type {
  SharedSettlementItem,
  SharedSettlementsPageData,
  SharedSplitMode,
} from "@/features/shared-settlements/types";

import type { SettlementDraft } from "./settlement-drafts";

const SETTLEMENT_STATUS_LABELS: Record<SettlementDraft["settlementStatus"], string> = {
  open: "Open",
  settled: "Settled",
  ignored: "Ignored",
};

export function SettlementEditor({
  data,
  item,
  draft,
  isSaving,
  isSaveDisabled,
  onChange,
  onSave,
}: {
  data: SharedSettlementsPageData;
  item: SharedSettlementItem;
  draft: SettlementDraft;
  isSaving: boolean;
  isSaveDisabled: boolean;
  onChange: (next: SettlementDraft) => void;
  onSave: () => void;
}) {
  const fieldId = useId();
  const settled = item.splitState?.settlementStatus === "settled";
  const titleId = `${fieldId}-title`;

  return (
    <Card as="article" variant="subtle" padding="sm" aria-labelledby={titleId} className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 id={titleId} className="break-words text-sm font-semibold text-primary">
            <span dir="auto">{item.title}</span>
          </h3>
          <p className="text-xs text-muted">
            <span dir="ltr" className="tabular-nums-lining">{item.eventDate}</span>
            {" · "}
            {formatSourceKind(item.sourceKind)}
            {" · "}
            <MoneyAmount
              size="sm"
              className="font-medium"
              formatted={formatMoneyDisplay(item.totalAmount, item.workspaceCurrency)}
            />
          </p>
          {item.category ? (
            <p className="text-xs text-muted">
              Category: <span dir="auto">{item.category}</span>
            </p>
          ) : null}
          {item.splitState && item.settlementImpact ? (
            <p className="text-xs text-muted">
              Current impact: <span dir="auto">{item.settlementImpact.fromMemberName}</span> owes{" "}
              <span dir="auto">{item.settlementImpact.toMemberName}</span>{" "}
              <MoneyAmount
                size="sm"
                formatted={formatMoneyDisplay(item.settlementImpact.amount, item.workspaceCurrency)}
              />
            </p>
          ) : null}
        </div>
        <Badge tone={item.splitState ? "neutral" : "warning"} className="shrink-0">
          {item.splitState
            ? SETTLEMENT_STATUS_LABELS[item.splitState.settlementStatus]
            : "Needs split setup"}
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel htmlFor={`${fieldId}-payer`}>Payer</FieldLabel>
          <Select
            id={`${fieldId}-payer`}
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
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor={`${fieldId}-status`}>Settlement status</FieldLabel>
          <Select
            id={`${fieldId}-status`}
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
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor={`${fieldId}-mode`}>Split mode</FieldLabel>
          <Select
            id={`${fieldId}-mode`}
            aria-describedby={draft.splitMode === "equal" ? `${fieldId}-equal-hint` : undefined}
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
          </Select>
        </Field>
      </div>

      {draft.splitMode === "equal" ? (
        <FieldDescription id={`${fieldId}-equal-hint`}>
          Equal mode splits the event total evenly across the active members with 6-decimal
          reconciliation.
        </FieldDescription>
      ) : null}

      {draft.splitMode === "percentage" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.activeMembers.map((member) => (
            <Field key={member.id}>
              <FieldLabel htmlFor={`${fieldId}-bps-${member.id}`}>
                <span dir="auto">{member.displayName}</span> basis points
              </FieldLabel>
              <Input
                id={`${fieldId}-bps-${member.id}`}
                dir="ltr"
                className="tabular-nums-lining"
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
            </Field>
          ))}
        </div>
      ) : null}

      {draft.splitMode === "fixed" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.activeMembers.map((member) => (
            <Field key={member.id}>
              <FieldLabel htmlFor={`${fieldId}-amount-${member.id}`}>
                <span dir="auto">{member.displayName}</span> amount
              </FieldLabel>
              <Input
                id={`${fieldId}-amount-${member.id}`}
                dir="ltr"
                className="tabular-nums-lining"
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
            </Field>
          ))}
        </div>
      ) : null}

      {item.shareBreakdown.length > 0 ? (
        <dl className="grid gap-3 rounded-lg border border-default bg-surface p-3 sm:grid-cols-2">
          {item.shareBreakdown.map((share) => (
            <div key={share.memberId} className="min-w-0 space-y-0.5">
              <dt className="truncate text-xs font-medium text-muted">
                <span dir="auto">{share.memberName}</span>
              </dt>
              <dd>
                <MoneyAmount
                  className="font-semibold"
                  formatted={formatMoneyDisplay(share.amount, item.workspaceCurrency)}
                />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant={settled ? "secondary" : "primary"}
          className="max-sm:w-full"
          loading={isSaving}
          disabled={isSaveDisabled}
          onClick={onSave}
        >
          {isSaving ? "Saving..." : settled ? "Reopen split" : item.splitState ? "Update split" : "Start tracking"}
        </Button>
      </div>
    </Card>
  );
}
