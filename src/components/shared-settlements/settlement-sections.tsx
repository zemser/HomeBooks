"use client";

import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldLabel } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type {
  SharedSettlementItem,
  SharedSettlementsPageData,
} from "@/features/shared-settlements/types";

import type { SettlementDraft } from "./settlement-drafts";
import { SettlementEditor } from "./settlement-editor";

export type SettlementStatusFilter = "all" | "open" | "settled" | "ignored";

type UntrackedSettledExpense = SharedSettlementsPageData["untrackedSettledExpenses"][number];

type SettlementEditorListProps = {
  activeMembers: SharedSettlementsPageData["activeMembers"];
  drafts: Record<string, SettlementDraft>;
  savingItemId: string | null;
  onDraftChange: (expenseEventId: string, next: SettlementDraft) => void;
  onSave: (item: SharedSettlementItem) => void;
};

function SettlementEditorList({
  items,
  activeMembers,
  drafts,
  savingItemId,
  onDraftChange,
  onSave,
}: SettlementEditorListProps & { items: SharedSettlementItem[] }) {
  return (
    <div className="grid gap-3">
      {items.map((item) => (
        <SettlementEditor
          key={item.expenseEventId}
          activeMembers={activeMembers}
          item={item}
          draft={drafts[item.expenseEventId]}
          isSaving={savingItemId === item.expenseEventId}
          isSaveDisabled={savingItemId !== null}
          onChange={(next) => onDraftChange(item.expenseEventId, next)}
          onSave={() => onSave(item)}
        />
      ))}
    </div>
  );
}

export function NeedsSplitSetupSection({
  items,
  ...props
}: SettlementEditorListProps & { items: SharedSettlementItem[] }) {
  return (
    <Card className="grid gap-4">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <CardTitle>Needs split setup</CardTitle>
          <CardDescription>
            Only expenses marked Split this later appear here. Confirm payer and split
            rules for those opted-in shared rows.
          </CardDescription>
        </div>
      </CardHeader>

      {items.length === 0 ? (
        <EmptyState
          variant="plain"
          headingLevel="h3"
          className="py-6"
          title="Nothing waiting for split setup"
          description="No expenses marked Split this later are waiting for split setup right now."
        />
      ) : (
        <SettlementEditorList {...props} items={items} />
      )}
    </Card>
  );
}

export function UntrackedSettledSection({
  items,
  savingItemId,
  onReopen,
}: {
  items: UntrackedSettledExpense[];
  savingItemId: string | null;
  onReopen: (item: UntrackedSettledExpense) => void;
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <Card className="grid gap-4">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <CardTitle>Settled expenses outside tracking</CardTitle>
          <CardDescription>
            Reopen a split here to edit its source expense. It stays outside your open balance.
          </CardDescription>
        </div>
      </CardHeader>
      <DataTable ariaLabel="Settled expenses outside tracking" minWidthClassName="min-w-[28rem]">
        <DataTableHeader>
          <tr>
            <DataTableHead className="text-start">Expense</DataTableHead>
            <DataTableHead className="text-start">Date</DataTableHead>
            <DataTableHead className="text-end">
              <span className="sr-only">Actions</span>
            </DataTableHead>
          </tr>
        </DataTableHeader>
        <DataTableBody>
          {items.map((item) => (
            <DataTableRow key={item.expenseEventId}>
              <DataTableCell className="font-medium">
                <span dir="auto">{item.title}</span>
              </DataTableCell>
              <DataTableCell className="whitespace-nowrap text-muted">
                <span dir="ltr" className="tabular-nums-lining">{item.eventDate ?? "-"}</span>
              </DataTableCell>
              <DataTableCell className="text-end">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={savingItemId === item.expenseEventId}
                  disabled={savingItemId !== null}
                  onClick={() => onReopen(item)}
                >
                  Reopen split
                </Button>
              </DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>
    </Card>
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
  const filterId = useId();

  return (
    <Card className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-[1_1_18rem] space-y-1">
          <CardTitle>Tracked shared expenses</CardTitle>
          <CardDescription>
            Open items affect balances. Settled and ignored items stay visible for
            auditability.
          </CardDescription>
        </div>
        <div className="grid w-full gap-1.5 sm:w-48">
          <FieldLabel htmlFor={filterId}>Status filter</FieldLabel>
          <Select
            id={filterId}
            value={statusFilter}
            onChange={(event) =>
              onStatusFilterChange(event.target.value as SettlementStatusFilter)
            }
          >
            <option value="all">All</option>
            <option value="open">Open</option>
            <option value="settled">Settled</option>
            <option value="ignored">Ignored</option>
          </Select>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          variant="plain"
          headingLevel="h3"
          className="py-6"
          title="No matching expenses"
          description="No tracked shared expenses match this filter."
        />
      ) : (
        <SettlementEditorList {...props} items={items} />
      )}
    </Card>
  );
}
