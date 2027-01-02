import type { Dispatch, ReactNode, SetStateAction } from "react";

import { MonthPicker } from "@/components/dates/month-picker";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/checkbox";
import { DisclosureSummary, disclosureClass } from "@/components/ui/disclosure";
import { FieldDescription } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { StatusBanner } from "@/components/ui/status-banner";
import type {
  RecurringEntryItem,
  RecurringEntryVersionItem,
  RecurringPageData,
} from "@/features/recurring/types";
import { monthLabel } from "@/features/recurring/utils";

import {
  AmountVariesField,
  RecurringMoneyFields,
  RuleIdentityFields,
  RuleTitleField,
} from "./recurring-rule-fields";
import {
  nextMonthInputValue,
  type RuleFormState,
  type VersionFormState,
} from "./recurring-version-utils";

export function RecurringRuleEditor({
  open,
  onClose,
  data,
  selectedEntry,
  editState,
  setEditState,
  versionState,
  setVersionState,
  error,
  message,
  currentVersion,
  nextAmountVersion,
  latestAllowedStartMonth,
  isSavingEdit,
  isDeleting,
  isSavingVersion,
  isMutationPending,
  onSave,
  onDelete,
  onCreateVersion,
  children,
}: {
  open: boolean;
  onClose: () => void;
  data: RecurringPageData | null;
  selectedEntry: RecurringEntryItem | null;
  editState: RuleFormState | null;
  setEditState: Dispatch<SetStateAction<RuleFormState | null>>;
  versionState: VersionFormState;
  setVersionState: Dispatch<SetStateAction<VersionFormState>>;
  error: string | null;
  message: string | null;
  currentVersion: RecurringEntryVersionItem | null;
  nextAmountVersion: RecurringEntryVersionItem | null;
  latestAllowedStartMonth: string | undefined;
  isSavingEdit: boolean;
  isDeleting: boolean;
  isSavingVersion: boolean;
  isMutationPending: boolean;
  onSave: () => void;
  onDelete: () => void;
  onCreateVersion: () => void;
  children?: ReactNode;
}) {
  const updateEditState = (update: (current: RuleFormState) => RuleFormState) =>
    setEditState((current) => (current ? update(current) : current));

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      isOutsideDismissable={false}
      title={selectedEntry ? `Edit ${selectedEntry.title}` : "Edit recurring rule"}
      description="Change the name, start month, or amount. To raise it later, add that below."
      footer={
        selectedEntry && editState ? (
          <>
            <Button
              variant="danger"
              className="me-auto"
              loading={isDeleting}
              disabled={isMutationPending}
              onClick={onDelete}
            >
              {isDeleting ? "Deleting..." : "Delete rule"}
            </Button>
            <Button loading={isSavingEdit} disabled={isMutationPending} onClick={onSave}>
              {isSavingEdit ? "Saving..." : "Save rule"}
            </Button>
          </>
        ) : null
      }
    >
      <div className="flex flex-col gap-4">
        {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}
        {message ? <StatusBanner tone="positive">{message}</StatusBanner> : null}
        {!selectedEntry || !editState ? (
          <p className="text-sm text-muted">Select a recurring rule to edit it.</p>
        ) : (
          <>
            <RuleTitleField
              value={editState.title}
              onChange={(title) => updateEditState((current) => ({ ...current, title }))}
            />
            <Switch
              isSelected={editState.active}
              onChange={(active) => updateEditState((current) => ({ ...current, active }))}
              label="Rule is active in reports"
              description="Pause the rule to take it out of reports without deleting it."
            />
            <RuleIdentityFields
              value={editState}
              onChange={updateEditState}
              data={data}
              warnWhenLeavingShared={selectedEntry.classificationType === "shared"}
            />
            <RecurringMoneyFields
              value={editState}
              onChange={updateEditState}
              data={data}
              leading={
                <MonthPicker
                  label="Starts"
                  density="compact"
                  max={latestAllowedStartMonth}
                  value={editState.startsMonth}
                  onChange={(value) =>
                    updateEditState((current) => ({ ...current, startsMonth: value }))
                  }
                />
              }
            />
            <FieldDescription>
              {currentVersion && selectedEntry.versions.length > 1
                ? `Amount is what reports use from ${monthLabel(currentVersion.effectiveStartMonth)}. Earlier months stay in the timeline below.`
                : "Change Starts if this began in a different month. Change Amount if the number was wrong."}
              {nextAmountVersion
                ? ` Starts has to stay before ${monthLabel(nextAmountVersion.effectiveStartMonth)}.`
                : ""}
            </FieldDescription>
            <AmountVariesField
              value={editState.amountVaries}
              onChange={(amountVaries) => updateEditState((current) => ({ ...current, amountVaries }))}
            />

            <details className={disclosureClass}>
              <DisclosureSummary>Change amount from a later month</DisclosureSummary>
              <div className="flex flex-col gap-4 border-t border-default px-4 py-4">
                <p className="text-sm text-muted">
                  Rent going up in January? Keep the old amount through December, then start
                  the new amount from January. Past months stay as they were.
                </p>
                <RecurringMoneyFields
                  value={versionState}
                  onChange={setVersionState}
                  data={data}
                  leading={
                    <MonthPicker
                      label="New amount starts"
                      density="compact"
                      min={nextMonthInputValue()}
                      value={versionState.effectiveStartMonth}
                      onChange={(value) =>
                        setVersionState((current) => ({ ...current, effectiveStartMonth: value }))
                      }
                    />
                  }
                />
                <div>
                  <Button
                    variant="secondary"
                    loading={isSavingVersion}
                    disabled={isMutationPending}
                    onClick={onCreateVersion}
                  >
                    {isSavingVersion ? "Saving..." : "Save amount change"}
                  </Button>
                </div>
              </div>
            </details>

            {children}
          </>
        )}
      </div>
    </Modal>
  );
}
