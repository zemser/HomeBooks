import Link from "next/link";
import type { Dispatch, SetStateAction } from "react";

import { DatePicker } from "@/components/dates/date-picker";
import {
  AllocationEditor,
  type AllocationFormState,
} from "@/components/expenses/allocation-editor";
import {
  MemberAttributionFields,
  memberAttributionForClassificationType,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { Modal } from "@/components/shared/modal";
import { CategorySelect } from "@/components/workspaces/category-select";
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import type { WorkspaceMemberOption } from "@/features/expenses/types";
import {
  ONE_TIME_MANUAL_ENTRY_EVENT_KINDS,
  type OneTimeManualEntryClassificationType,
  type OneTimeManualEntryEventKind,
} from "@/features/manual-entries/constants";
import type { OneTimeManualEntryItem } from "@/features/manual-entries/types";
import type { WorkspaceCategoryItem } from "@/features/workspaces/types";

import {
  listClassificationOptions,
  manualEntryFormIsComplete,
  manualEntryRequirementMessage,
  type ManualEntryFormState,
} from "./history-form-state";

type ManualEntrySheetProps = {
  open: boolean;
  onClose: () => void;
  error: string | null;
  selectedManualEntry: OneTimeManualEntryItem | null;
  manualEntryForm: ManualEntryFormState;
  setManualEntryForm: Dispatch<SetStateAction<ManualEntryFormState>>;
  manualEntryAllocationForm: AllocationFormState;
  setManualEntryAllocationForm: Dispatch<SetStateAction<AllocationFormState>>;
  members: WorkspaceMemberOption[];
  categoryCatalog: WorkspaceCategoryItem[];
  hasDefinedCategories: boolean;
  isSavingManualEntry: boolean;
  isSavingManualAllocation: boolean;
  startNewManualEntry: () => void;
  handleManualEntryKindChange: (eventKind: OneTimeManualEntryEventKind) => void;
  onSubmit: () => void;
  onSaveAllocation: () => void;
};

export function ManualEntrySheet({
  open,
  onClose,
  error,
  selectedManualEntry,
  manualEntryForm,
  setManualEntryForm,
  manualEntryAllocationForm,
  setManualEntryAllocationForm,
  members,
  categoryCatalog,
  hasDefinedCategories,
  isSavingManualEntry,
  isSavingManualAllocation,
  startNewManualEntry,
  handleManualEntryKindChange,
  onSubmit,
  onSaveAllocation,
}: ManualEntrySheetProps) {
  const isEditingManualEntry = Boolean(selectedManualEntry);
  const canSaveManualEntry = manualEntryFormIsComplete(manualEntryForm);
  const manualEntryClassificationOptions = listClassificationOptions(manualEntryForm.eventKind);
  const manualEntryAllocationSourceDirty = Boolean(
    selectedManualEntry &&
      (Math.abs((Number(manualEntryForm.amount) || 0) - Number(selectedManualEntry.originalAmount)) >=
        0.000001 ||
        manualEntryForm.eventDate !== selectedManualEntry.eventDate),
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditingManualEntry ? "Edit expense or income" : "Add expense or income"}
      description="This is not from a bank import. After you save, you’ll see it in this month and in Reports."
    >
    <article className="stack compact">
      {error ? <p className="status error" role="alert">{error}</p> : null}
      {isEditingManualEntry ? (
        <div className="action-row">
          <button
            className="button button-secondary"
            type="button"
            onClick={startNewManualEntry}
          >
            New entry
          </button>
        </div>
      ) : null}

      <form
        className="stack compact"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <label className="field">
          <span>Title</span>
          <input
            className="input"
            required
            value={manualEntryForm.title}
            onChange={(event) =>
              setManualEntryForm((current) => ({ ...current, title: event.target.value }))
            }
            placeholder="Annual bonus"
          />
        </label>

        <div className="inline-form">
          <label className="field">
            <span>Kind</span>
            <select
              className="input"
              value={manualEntryForm.eventKind}
              onChange={(event) =>
                handleManualEntryKindChange(
                  event.target.value as OneTimeManualEntryEventKind,
                )
              }
            >
              {ONE_TIME_MANUAL_ENTRY_EVENT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {kind}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Classification</span>
            <select
              className="input"
              value={manualEntryForm.classificationType}
              onChange={(event) => {
                const classificationType = event.target
                  .value as OneTimeManualEntryClassificationType;
                const nextAttribution = memberAttributionForClassificationType(
                  classificationType,
                  {
                    personalOwnerMemberId: manualEntryForm.personalOwnerMemberId,
                    paidByMemberId: manualEntryForm.payerMemberId,
                    receivedByMemberId: manualEntryForm.receivedByMemberId,
                  },
                );
                setManualEntryForm((current) => ({
                  ...current,
                  classificationType,
                  personalOwnerMemberId: nextAttribution.personalOwnerMemberId,
                  payerMemberId: nextAttribution.paidByMemberId,
                  receivedByMemberId: nextAttribution.receivedByMemberId,
                  splitForSettlement:
                    classificationType === "shared" ? current.splitForSettlement : false,
                }));
              }}
            >
              {manualEntryClassificationOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>

          <MemberAttributionFields
            classificationType={manualEntryForm.classificationType}
            value={{
              personalOwnerMemberId: manualEntryForm.personalOwnerMemberId,
              paidByMemberId: manualEntryForm.payerMemberId,
              receivedByMemberId: manualEntryForm.receivedByMemberId,
            }}
            members={members}
            onChange={(next) =>
              setManualEntryForm((current) => ({
                ...current,
                personalOwnerMemberId: next.personalOwnerMemberId,
                payerMemberId: next.paidByMemberId,
                receivedByMemberId: next.receivedByMemberId,
              }))
            }
          />
          <SplitForSettlementField
            classificationType={manualEntryForm.classificationType}
            value={manualEntryForm.splitForSettlement}
            canSplit={members.length >= 2}
            warnWhenLeavingShared={selectedManualEntry?.classificationType === "shared"}
            onChange={(splitForSettlement) =>
              setManualEntryForm((current) => ({ ...current, splitForSettlement }))
            }
          />
        </div>

        <div className="inline-form">
          <label className="field">
            <span>Category</span>
            <CategorySelect
              categories={categoryCatalog}
              categoryId={manualEntryForm.categoryId}
              categoryName={manualEntryForm.category}
              onChange={(categoryId, category) =>
                setManualEntryForm((current) => ({ ...current, category, categoryId }))
              }
              blankLabel="Uncategorized"
            />
          </label>

          <label className="field">
            <span>Amount</span>
            <input
              className="input"
              inputMode="decimal"
              min="0.01"
              required
              step="0.01"
              type="number"
              value={manualEntryForm.amount}
              onChange={(event) =>
                setManualEntryForm((current) => ({ ...current, amount: event.target.value }))
              }
            />
          </label>

          <DatePicker
            label="Date"
            value={manualEntryForm.eventDate}
            onChange={(value) =>
              setManualEntryForm((current) => ({
                ...current,
                eventDate: value,
              }))
            }
          />
        </div>

        {!hasDefinedCategories ? (
          <p className="helper-text">
            Add categories in <Link href="/settings">settings</Link> to turn this into a
            shared pick-list.
          </p>
        ) : null}

        {!canSaveManualEntry ? (
          <p className="helper-text">{manualEntryRequirementMessage(manualEntryForm)}</p>
        ) : null}

        <div className="action-row">
          <button
            className="button"
            disabled={isSavingManualEntry || !canSaveManualEntry}
            type="submit"
          >
            {isSavingManualEntry
              ? "Saving..."
              : isEditingManualEntry
                ? "Save"
                : "Save and show in this month"}
          </button>
          {isEditingManualEntry ? (
            <button className="link-button" type="button" onClick={startNewManualEntry}>
              Cancel edit
            </button>
          ) : null}
        </div>
      </form>

      {isEditingManualEntry ? <div className="card stack compact allocation-panel">
        <div>
          <h3>Adjusted-period allocation</h3>
          <p className="muted-text">
            Keep payment-date behavior or split this one-time entry across the months
            it really belongs to.
          </p>
        </div>

        {!selectedManualEntry ? (
          <p className="helper-text">
            Create a manual entry first, or select one from the saved list to adjust
            its allocation.
          </p>
        ) : !isReportableFxNormalizedSpend(selectedManualEntry) ? (
          <p className="helper-text">Allocation becomes available after conversion.</p>
        ) : manualEntryAllocationSourceDirty ? (
          <p className="status warning">
            Save amount or date changes before editing allocation so reporting totals
            stay aligned.
          </p>
        ) : (
          <AllocationEditor
            currency={selectedManualEntry.workspaceCurrency}
            form={manualEntryAllocationForm}
            isSaving={isSavingManualAllocation}
            onSave={onSaveAllocation}
            setForm={setManualEntryAllocationForm}
            sourceDate={selectedManualEntry.eventDate}
            totalAmount={selectedManualEntry.normalizedAmount}
          />
        )}
      </div> : null}
    </article>
    </Modal>
  );
}
