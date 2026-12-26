import type { Dispatch, SetStateAction } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { MoneyAmount } from "@/components/ui/money-amount";
import { formatMoneyDisplay } from "@/features/expenses/presentation";
import type {
  RecurringEntryItem,
  RecurringEntryVersionItem,
  RecurringPageData,
} from "@/features/recurring/types";
import { monthLabel } from "@/features/recurring/utils";

import { RecurringMoneyFields } from "./recurring-rule-fields";
import {
  canEditHistoryAmount,
  canRemoveAmountChange,
  type VersionFormState,
  versionsByStart,
  versionToFormState,
} from "./recurring-version-utils";

export function AmountTimeline({
  entry,
  data,
  editingVersionId,
  setEditingVersionId,
  versionEditState,
  setVersionEditState,
  isSavingVersionEdit,
  isMutationPending,
  onUpdateVersion,
  onDeleteVersion,
}: {
  entry: RecurringEntryItem;
  data: RecurringPageData | null;
  editingVersionId: string | null;
  setEditingVersionId: Dispatch<SetStateAction<string | null>>;
  versionEditState: VersionFormState | null;
  setVersionEditState: Dispatch<SetStateAction<VersionFormState | null>>;
  isSavingVersionEdit: boolean;
  isMutationPending: boolean;
  onUpdateVersion: () => void;
  onDeleteVersion: (version: RecurringEntryVersionItem) => void;
}) {
  if (entry.versions.length <= 1) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`amount-timeline-${entry.id}`}>
      <div className="space-y-1">
        <h3 id={`amount-timeline-${entry.id}`} className="text-base font-semibold text-primary">
          Amount timeline
        </h3>
        <p className="text-sm text-muted">
          The amount on the form is the current period. Edit an earlier or later row only to
          fix a typo.
        </p>
      </div>
      {versionEditState && editingVersionId ? (
        <Card as="div" variant="subtle" padding="sm" className="flex flex-col gap-4">
          <p className="text-sm font-medium text-primary">
            Editing {monthLabel(versionEditState.effectiveStartMonth)}.
          </p>
          <RecurringMoneyFields
            value={versionEditState}
            onChange={(update) =>
              setVersionEditState((current) => (current ? update(current) : current))
            }
            data={data}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button loading={isSavingVersionEdit} disabled={isMutationPending} onClick={onUpdateVersion}>
              {isSavingVersionEdit ? "Saving..." : "Save amount"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setEditingVersionId(null);
                setVersionEditState(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </Card>
      ) : null}
      <DataTable ariaLabel="Amount timeline" tableClassName="[&_td]:px-3 [&_th]:px-3">
        <DataTableHeader>
          <tr>
            <DataTableHead className="text-start">From</DataTableHead>
            <DataTableHead className="text-start">Until</DataTableHead>
            <DataTableHead numeric>Amount</DataTableHead>
            <DataTableHead>
              <span className="sr-only">Actions</span>
            </DataTableHead>
          </tr>
        </DataTableHeader>
        <DataTableBody>
          {versionsByStart(entry).map((version) => {
            const startLabel = monthLabel(version.effectiveStartMonth);

            return (
              <DataTableRow key={version.id} selected={entry.currentVersion?.id === version.id}>
                <DataTableCell>{startLabel}</DataTableCell>
                <DataTableCell>
                  {version.effectiveEndMonth ? monthLabel(version.effectiveEndMonth) : "Ongoing"}
                </DataTableCell>
                <DataTableCell numeric>
                  <MoneyAmount formatted={formatMoneyDisplay(version.amount, version.currency)} />
                </DataTableCell>
                <DataTableCell className="py-2 ps-0">
                  <div className="flex flex-wrap items-center justify-end gap-1">
                    {canEditHistoryAmount(entry, version) ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="px-2"
                        aria-label={`Edit the amount from ${startLabel}`}
                        onClick={() => {
                          setEditingVersionId(version.id);
                          setVersionEditState(
                            versionToFormState(version, data?.workspaceCurrency ?? version.currency),
                          );
                        }}
                      >
                        Edit
                      </Button>
                    ) : (
                      <Badge tone="brand" size="sm">
                        Current
                      </Badge>
                    )}
                    {canRemoveAmountChange(entry, version) ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="px-2 text-status-negative"
                        aria-label={`Remove the amount change from ${startLabel}`}
                        disabled={isMutationPending}
                        onClick={() => onDeleteVersion(version)}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </DataTableCell>
              </DataTableRow>
            );
          })}
        </DataTableBody>
      </DataTable>
    </section>
  );
}
