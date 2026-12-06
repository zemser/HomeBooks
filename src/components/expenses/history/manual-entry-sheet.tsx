import Link from "next/link";
import { useId } from "react";

import { DatePicker } from "@/components/dates/date-picker";
import { AllocationEditor } from "@/components/expenses/allocation-editor";
import {
  MemberAttributionFields,
  memberAttributionForClassificationType,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { Button } from "@/components/ui/button";
import { CategoryPicker } from "@/components/ui/category-picker";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { StatusBanner } from "@/components/ui/status-banner";
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import { classificationsForEventKind } from "@/features/expenses/payer";
import {
  ONE_TIME_MANUAL_ENTRY_EVENT_KINDS,
  type OneTimeManualEntryClassificationType,
  type OneTimeManualEntryEventKind,
} from "@/features/manual-entries/constants";

import {
  MANUAL_ENTRY_CLASSIFICATION_OPTIONS,
  manualEntryFormIsComplete,
  manualEntryRequirementMessage,
} from "./history-form-state";
import type { HistoryEditorsState } from "./use-history-editors";
import type { HistoryQueryState } from "./use-history-query";

export function ManualEntrySheet({
  query,
  editors,
}: {
  query: HistoryQueryState;
  editors: HistoryEditorsState;
}) {
  const { members, categoryCatalog, error } = query;
  const {
    isManualEntryModalOpen: open,
    setIsManualEntryModalOpen,
    selectedManualEntry,
    manualEntryForm,
    setManualEntryForm,
    manualEntryAllocationForm,
    setManualEntryAllocationForm,
    isSavingManualEntry,
    isSavingManualAllocation,
    startNewManualEntry,
    handleManualEntryKindChange,
    saveManualEntry,
    saveManualEntryAllocation,
  } = editors;
  const fieldId = useId();
  const formId = `${fieldId}-form`;
  const canSaveManualEntry = manualEntryFormIsComplete(manualEntryForm);
  const manualEntryClassificationOptions = classificationsForEventKind(
    manualEntryForm.eventKind,
    MANUAL_ENTRY_CLASSIFICATION_OPTIONS,
  );
  const manualEntryAllocationSourceDirty = Boolean(
    selectedManualEntry &&
      (Math.abs((Number(manualEntryForm.amount) || 0) - Number(selectedManualEntry.originalAmount)) >=
        0.000001 ||
        manualEntryForm.eventDate !== selectedManualEntry.eventDate),
  );

  const saveLabel = isSavingManualEntry
    ? "Saving..."
    : selectedManualEntry
      ? "Save"
      : "Save and show in this month";

  return (
    <Sheet
      open={open}
      onClose={() => setIsManualEntryModalOpen(false)}
      size="lg"
      title={selectedManualEntry ? "Edit expense or income" : "Add expense or income"}
      description="This is not from a bank import. After you save, you’ll see it in this month and in Reports."
      footer={
        <>
          {selectedManualEntry ? (
            <Button variant="ghost" onClick={startNewManualEntry}>
              Cancel edit
            </Button>
          ) : null}
          <Button
            type="submit"
            form={formId}
            loading={isSavingManualEntry}
            disabled={!canSaveManualEntry}
          >
            {saveLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}
        {selectedManualEntry ? (
          <div>
            <Button size="sm" variant="secondary" onClick={startNewManualEntry}>
              New entry
            </Button>
          </div>
        ) : null}

        <form
          id={formId}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            saveManualEntry();
          }}
        >
          <Field>
            <FieldLabel htmlFor={`${fieldId}-title`}>Title</FieldLabel>
            <Input
              id={`${fieldId}-title`}
              required
              value={manualEntryForm.title}
              onChange={(event) =>
                setManualEntryForm((current) => ({ ...current, title: event.target.value }))
              }
              placeholder="Annual bonus"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${fieldId}-kind`}>Kind</FieldLabel>
              <Select
                id={`${fieldId}-kind`}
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
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor={`${fieldId}-classification`}>Classification</FieldLabel>
              <Select
                id={`${fieldId}-classification`}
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
              </Select>
            </Field>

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
            <div className="sm:col-span-2">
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
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <CategoryPicker
                label="Category"
                categories={categoryCatalog}
                value={manualEntryForm.category}
                blankLabel="Uncategorized"
                onChange={(category, categoryId) =>
                  setManualEntryForm((current) => ({
                    ...current,
                    category,
                    categoryId: categoryId ?? "",
                  }))
                }
              />
            </div>

            <Field>
              <FieldLabel htmlFor={`${fieldId}-amount`}>Amount</FieldLabel>
              <Input
                id={`${fieldId}-amount`}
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
            </Field>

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

          {categoryCatalog.length === 0 ? (
            <FieldDescription>
              Add categories in{" "}
              <Link className="font-medium text-accent-text underline-offset-2 hover:underline" href="/settings">
                settings
              </Link>{" "}
              to turn this into a shared pick-list.
            </FieldDescription>
          ) : null}

          {!canSaveManualEntry ? (
            <FieldDescription>{manualEntryRequirementMessage(manualEntryForm)}</FieldDescription>
          ) : null}
        </form>

        {selectedManualEntry ? (
          <Card as="section" variant="subtle" className="flex flex-col gap-4" aria-label="Adjusted-period allocation">
            <div className="space-y-1">
              <CardTitle>Adjusted-period allocation</CardTitle>
              <CardDescription>
                Keep payment-date behavior or split this one-time entry across the months
                it really belongs to.
              </CardDescription>
            </div>

            {!isReportableFxNormalizedSpend(selectedManualEntry) ? (
              <FieldDescription>Allocation becomes available after conversion.</FieldDescription>
            ) : manualEntryAllocationSourceDirty ? (
              <StatusBanner tone="warning">
                Save amount or date changes before editing allocation so reporting totals
                stay aligned.
              </StatusBanner>
            ) : (
              <AllocationEditor
                currency={selectedManualEntry.workspaceCurrency}
                form={manualEntryAllocationForm}
                isSaving={isSavingManualAllocation}
                onSave={saveManualEntryAllocation}
                setForm={setManualEntryAllocationForm}
                sourceDate={selectedManualEntry.eventDate}
                totalAmount={selectedManualEntry.normalizedAmount}
              />
            )}
          </Card>
        ) : null}
      </div>
    </Sheet>
  );
}
