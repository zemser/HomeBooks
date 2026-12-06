import { Badge } from "@/components/ui/badge";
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
import { MoneyAmount } from "@/components/ui/money-amount";
import {
  formatAllocationSummary,
  formatExpenseAmount,
  formatManualEntryClassificationSummary,
} from "@/features/expenses/presentation";
import type { OneTimeManualEntryItem } from "@/features/manual-entries/types";
import { cn } from "@/lib/cn";
import { formatYearMonthLabel } from "@/lib/dates/months";

type ManualEntriesTableProps = {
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
};

const JUST_SAVED_ROW_CLASS =
  "motion-safe:animate-row-saved motion-reduce:bg-accent-soft/60";

function EntryBadges({ entry }: { entry: OneTimeManualEntryItem }) {
  return (
    <>
      <Badge size="sm">{formatManualEntryClassificationSummary(entry)}</Badge>
      <Badge
        size="sm"
        tone={entry.allocation?.reportingMode === "allocated_period" ? "warning" : "neutral"}
      >
        {formatAllocationSummary(entry.allocation)}
      </Badge>
    </>
  );
}

function EntryActions({
  entry,
  isDeleting,
  pendingDeleteId,
  onEdit,
  onRequestDelete,
}: {
  entry: OneTimeManualEntryItem;
  isDeleting: boolean;
  pendingDeleteId: string | null;
  onEdit: (manualEntryId: string) => void;
  onRequestDelete: (manualEntryId: string) => void;
}) {
  const isDeletingThisEntry = isDeleting && pendingDeleteId === entry.id;

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button
        variant="ghost"
        size="sm"
        className="text-accent-text"
        onClick={(event) => {
          event.stopPropagation();
          onEdit(entry.id);
        }}
      >
        Edit
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="text-accent-text"
        disabled={isDeletingThisEntry}
        onClick={(event) => {
          event.stopPropagation();
          onRequestDelete(entry.id);
        }}
      >
        {isDeletingThisEntry ? "Deleting..." : "Delete"}
      </Button>
    </div>
  );
}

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
}: ManualEntriesTableProps) {
  return (
    <Card as="article" className="flex min-w-0 flex-col gap-4">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <CardTitle>Cash and one-off entries</CardTitle>
          <CardDescription>
            Not from a bank import. Expenses show in this month’s spending. Income shows
            in Reports under Income.
          </CardDescription>
        </div>
        <Button onClick={onAdd}>Add expense or income</Button>
      </CardHeader>

      {!showManualsTable ? (
        <EmptyState
          variant="plain"
          headingLevel="h3"
          className="py-8"
          title="Pick a month to see cash and one-off entries for that month, or add one now."
        />
      ) : null}

      {showManualsTable && oneTimeManualEntries.length === 0 ? (
        <EmptyState
          variant="plain"
          headingLevel="h3"
          className="py-8"
          title={`Nothing added for ${formatYearMonthLabel(scopeMonth)} yet.`}
          description="Cash, reimbursements, bonuses, and other items that never hit the bank go here — not in the imported table below."
        />
      ) : null}

      {showManualsTable && oneTimeManualEntries.length > 0 ? (
        <>
          <DataTable
            className="hidden md:block"
            ariaLabel="Cash and one-off entries"
            minWidthClassName="min-w-[48rem]"
          >
            <DataTableHeader>
              <tr>
                <DataTableHead className="text-start">Date</DataTableHead>
                <DataTableHead className="text-start">Title</DataTableHead>
                <DataTableHead className="text-start">Kind</DataTableHead>
                <DataTableHead numeric>Amount</DataTableHead>
                <DataTableHead className="text-start">Classification</DataTableHead>
                <DataTableHead className="text-start">Reporting</DataTableHead>
                <DataTableHead className="text-start">Actions</DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              {oneTimeManualEntries.map((entry) => (
                <DataTableRow
                  interactive
                  selected={selectedManualEntryId === entry.id}
                  className={cn(
                    "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-primary/40",
                    justSavedManualEntryId === entry.id && JUST_SAVED_ROW_CLASS,
                  )}
                  data-manual-entry-id={entry.id}
                  key={entry.id}
                  onClick={() => onEdit(entry.id)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(entry.id);
                    }
                  }}
                  tabIndex={0}
                >
                  <DataTableCell className="whitespace-nowrap tabular-nums-lining">
                    {entry.eventDate}
                  </DataTableCell>
                  <DataTableCell>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <strong className="font-semibold"><bdi>{entry.title}</bdi></strong>
                      <span className="text-xs text-muted">
                        <bdi>{entry.payerMemberName ?? "Unassigned"}</bdi>
                      </span>
                    </div>
                  </DataTableCell>
                  <DataTableCell>{entry.eventKind}</DataTableCell>
                  <DataTableCell numeric className="whitespace-nowrap">
                    <MoneyAmount formatted={formatExpenseAmount(entry)} />
                  </DataTableCell>
                  <DataTableCell>
                    <Badge size="sm">{formatManualEntryClassificationSummary(entry)}</Badge>
                  </DataTableCell>
                  <DataTableCell>
                    <Badge
                      size="sm"
                      tone={
                        entry.allocation?.reportingMode === "allocated_period"
                          ? "warning"
                          : "neutral"
                      }
                    >
                      {formatAllocationSummary(entry.allocation)}
                    </Badge>
                  </DataTableCell>
                  <DataTableCell>
                    <EntryActions
                      entry={entry}
                      isDeleting={isDeleting}
                      pendingDeleteId={pendingDeleteId}
                      onEdit={onEdit}
                      onRequestDelete={onRequestDelete}
                    />
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>

          <ul
            className="flex flex-col divide-y divide-default overflow-hidden rounded-xl border border-default md:hidden"
            aria-label="Cash and one-off entries"
          >
            {oneTimeManualEntries.map((entry) => (
              <li
                key={entry.id}
                data-manual-entry-id={entry.id}
                data-selected={selectedManualEntryId === entry.id || undefined}
                className={cn(
                  "flex flex-col gap-3 p-4",
                  selectedManualEntryId === entry.id && "bg-accent-soft/50",
                  justSavedManualEntryId === entry.id && JUST_SAVED_ROW_CLASS,
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <strong className="font-semibold"><bdi>{entry.title}</bdi></strong>
                    <span className="text-xs text-muted">
                      <span className="tabular-nums-lining">{entry.eventDate}</span>
                      {" · "}
                      {entry.eventKind}
                      {" · "}
                      <span dir="auto">{entry.payerMemberName ?? "Unassigned"}</span>
                    </span>
                  </div>
                  <MoneyAmount className="shrink-0 font-semibold" formatted={formatExpenseAmount(entry)} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <EntryBadges entry={entry} />
                </div>
                <EntryActions
                      entry={entry}
                      isDeleting={isDeleting}
                      pendingDeleteId={pendingDeleteId}
                      onEdit={onEdit}
                      onRequestDelete={onRequestDelete}
                    />
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Card>
  );
}
