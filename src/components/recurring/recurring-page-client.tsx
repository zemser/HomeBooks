"use client";

import { useEffect, useMemo, useState } from "react";

import { StatusBanner } from "@/components/ui/status-banner";
import { normalizeClassificationForEventKind } from "@/features/expenses/payer";
import type { RecurringPageData } from "@/features/recurring/types";
import {
  currentMonthString,
  previousMonthString,
} from "@/features/recurring/utils";
import { formatMonthInputValue } from "@/features/reporting/presentation";

import { AddRecurringRuleModal } from "./add-recurring-rule-modal";
import { AmountTimeline } from "./amount-timeline";
import { RecurringConfirmDialog } from "./recurring-confirm-dialog";
import { RecurringRuleEditor } from "./recurring-rule-editor";
import { RecurringRuleList } from "./recurring-rule-list";
import { RecurringThisMonthTable } from "./recurring-this-month-table";
import {
  type CreateRuleState,
  initialCreateState,
  initialVersionState,
  nextAmountVersionOf,
  nextMonthInputValue,
  openingVersionOf,
  type RecurringConfirm,
  type RuleFormState,
  toAmountInputValue,
  todayMonthInputValue,
  type VersionFormState,
} from "./recurring-version-utils";
import { useRecurringMutations } from "./use-recurring-mutations";

type RecurringResponse = RecurringPageData & {
  error?: string;
};

export function RecurringPageClient({ initialData }: { initialData: RecurringPageData }) {
  const [data, setData] = useState<RecurringPageData | null>(initialData);
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [createState, setCreateState] = useState<CreateRuleState>(initialCreateState);
  const [editState, setEditState] = useState<RuleFormState | null>(null);
  const [versionState, setVersionState] = useState<VersionFormState>(initialVersionState);
  const [editingVersionId, setEditingVersionId] = useState<string | null>(null);
  const [versionEditState, setVersionEditState] = useState<VersionFormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<RecurringConfirm | null>(null);

  async function loadPage() {
    setError(null);

    try {
      const currentMonth = currentMonthString();
      const search = new URLSearchParams({
        startMonth: currentMonth,
        endMonth: currentMonth,
      });
      const response = await fetch(`/api/recurring?${search.toString()}`);
      const payload = (await response.json()) as RecurringResponse;

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not load recurring entries.");
      }

      setData(payload);
      setCreateState((current) => ({
        ...current,
        currency: payload.workspaceCurrency,
      }));
      setVersionState((current) => ({
        ...current,
        currency: current.currency || payload.workspaceCurrency,
      }));
      setSelectedEntryId((current) => {
        if (
          current &&
          payload.recurringEntries.some((entry) => entry.id === current)
        ) {
          return current;
        }

        return null;
      });
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load recurring entries.",
      );
      setData(null);
      setSelectedEntryId(null);
      setIsEditModalOpen(false);
    }
  }

  const selectedEntry = useMemo(
    () => data?.recurringEntries.find((entry) => entry.id === selectedEntryId) ?? null,
    [data?.recurringEntries, selectedEntryId],
  );
  const openingVersion = selectedEntry ? openingVersionOf(selectedEntry) : null;
  const currentVersion = selectedEntry?.currentVersion ?? openingVersion;
  const nextAmountVersion = selectedEntry ? nextAmountVersionOf(selectedEntry) : null;
  const latestAllowedStartMonth = nextAmountVersion
    ? formatMonthInputValue(previousMonthString(nextAmountVersion.effectiveStartMonth))
    : undefined;

  const mutations = useRecurringMutations({
    selectedEntry,
    openingVersion,
    currentVersion,
    createState,
    setCreateState,
    editState,
    versionState,
    editingVersionId,
    setEditingVersionId,
    versionEditState,
    setVersionEditState,
    setError,
    setMessage,
    setConfirmDialog,
    setIsCreateModalOpen,
    setIsEditModalOpen,
    reloadPage: loadPage,
  });
  const { pending } = mutations;

  useEffect(() => {
    if (!selectedEntry) {
      setEditState(null);
      setEditingVersionId(null);
      setVersionEditState(null);
      setVersionState((current) => ({
        ...current,
        effectiveStartMonth: nextMonthInputValue(),
      }));
      return;
    }

    const classificationType = normalizeClassificationForEventKind(
      selectedEntry.eventKind,
      selectedEntry.classificationType,
    );
    const openingVersion = openingVersionOf(selectedEntry);
    const currentVersion = selectedEntry.currentVersion ?? openingVersion;

    setEditState({
      title: selectedEntry.title,
      eventKind: selectedEntry.eventKind,
      personalOwnerMemberId: selectedEntry.personalOwnerMemberId ?? "",
      payerMemberId: selectedEntry.payerMemberId ?? "",
      receivedByMemberId: selectedEntry.receivedByMemberId ?? "",
      classificationType,
      splitForSettlement: Boolean(selectedEntry.splitForSettlement),
      category: selectedEntry.category ?? "",
      categoryId: selectedEntry.categoryId ?? "",
      active: selectedEntry.active,
      amountVaries: selectedEntry.amountVaries,
      startsMonth: openingVersion
        ? formatMonthInputValue(openingVersion.effectiveStartMonth)
        : todayMonthInputValue(),
      amount: currentVersion?.amount ? toAmountInputValue(currentVersion.amount) : "",
      currency: currentVersion?.currency ?? data?.workspaceCurrency ?? "ILS",
      normalizationMode: currentVersion?.normalizationMode ?? "none",
    });
    setVersionState({
      effectiveStartMonth: nextMonthInputValue(),
      amount: currentVersion?.amount ? toAmountInputValue(currentVersion.amount) : "",
      currency: currentVersion?.currency ?? data?.workspaceCurrency ?? "ILS",
      normalizationMode: currentVersion?.normalizationMode ?? "none",
    });
  }, [data?.workspaceCurrency, selectedEntry]);

  return (
    <div className="flex flex-col gap-6">
      {error && !isEditModalOpen && !isCreateModalOpen ? (
        <StatusBanner tone="negative">{error}</StatusBanner>
      ) : null}
      {message ? <StatusBanner tone="positive">{message}</StatusBanner> : null}

      <RecurringRuleList
        entries={data?.recurringEntries}
        selectedEntryId={selectedEntryId}
        onAddRule={() => {
          setError(null);
          setIsCreateModalOpen(true);
        }}
        onSelectRule={(entryId) => {
          setError(null);
          setMessage(null);
          setSelectedEntryId(entryId);
          setIsEditModalOpen(true);
        }}
      />

      <RecurringThisMonthTable generatedEntries={data?.generatedEntries} />

      <AddRecurringRuleModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        data={data}
        error={error}
        createState={createState}
        setCreateState={setCreateState}
        isSaving={pending.isSavingCreate}
        isMutationPending={pending.isAnyMutationPending}
        onSave={mutations.createRule}
      />

      <RecurringRuleEditor
        open={isEditModalOpen && Boolean(selectedEntry && editState)}
        onClose={() => {
          setIsEditModalOpen(false);
          setConfirmDialog(null);
          setEditingVersionId(null);
          setVersionEditState(null);
        }}
        data={data}
        selectedEntry={selectedEntry}
        editState={editState}
        setEditState={setEditState}
        versionState={versionState}
        setVersionState={setVersionState}
        error={error}
        message={message}
        currentVersion={currentVersion}
        nextAmountVersion={nextAmountVersion}
        latestAllowedStartMonth={latestAllowedStartMonth}
        isSavingEdit={pending.isSavingEdit}
        isDeleting={pending.isDeleting}
        isSavingVersion={pending.isSavingVersion}
        isMutationPending={pending.isAnyMutationPending}
        onSave={mutations.requestSaveRule}
        onDelete={mutations.requestDeleteRule}
        onCreateVersion={mutations.createVersion}
      >
        {selectedEntry ? (
          <AmountTimeline
            entry={selectedEntry}
            data={data}
            editingVersionId={editingVersionId}
            setEditingVersionId={setEditingVersionId}
            versionEditState={versionEditState}
            setVersionEditState={setVersionEditState}
            isSavingVersionEdit={pending.isSavingVersionEdit}
            isMutationPending={pending.isAnyMutationPending}
            onUpdateVersion={mutations.requestUpdateVersion}
            onDeleteVersion={mutations.requestDeleteVersion}
          />
        ) : null}
      </RecurringRuleEditor>
      <RecurringConfirmDialog
        dialog={confirmDialog}
        ruleTitle={selectedEntry?.title}
        pending={pending}
        onClose={() => setConfirmDialog(null)}
        onConfirm={mutations.confirmDialogAction}
      />
    </div>
  );
}
