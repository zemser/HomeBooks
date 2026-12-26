"use client";

import { useEffect, useMemo, useState, useTransition } from "react";

import { normalizeClassificationForEventKind } from "@/features/expenses/payer";
import { formatMoneyDisplay } from "@/features/expenses/presentation";
import type {
  RecurringEntryVersionItem,
  RecurringPageData,
} from "@/features/recurring/types";
import {
  currentMonthString,
  monthLabel,
  previousMonthString,
} from "@/features/recurring/utils";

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
  moneyFieldsChanged,
  nextAmountVersionOf,
  nextMonthInputValue,
  openingVersionOf,
  type RecurringConfirm,
  type RuleFormState,
  todayMonthInputValue,
  toMonthInputValue,
  type VersionFormState,
  versionReportsRangeLabel,
} from "./recurring-version-utils";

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
  const [isLoading, setIsLoading] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSavingCreate, startSavingCreate] = useTransition();
  const [isSavingEdit, startSavingEdit] = useTransition();
  const [isSavingVersion, startSavingVersion] = useTransition();
  const [isSavingVersionEdit, startSavingVersionEdit] = useTransition();
  const [isDeleting, startDeleting] = useTransition();
  const [isDeletingVersion, startDeletingVersion] = useTransition();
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
    } finally {
      setIsLoading(false);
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
    ? toMonthInputValue(previousMonthString(nextAmountVersion.effectiveStartMonth))
    : undefined;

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
      startsMonth: openingVersion
        ? toMonthInputValue(openingVersion.effectiveStartMonth)
        : todayMonthInputValue(),
      amount: currentVersion?.amount ? Number(currentVersion.amount).toFixed(2) : "",
      currency: currentVersion?.currency ?? data?.workspaceCurrency ?? "ILS",
      normalizationMode: currentVersion?.normalizationMode ?? "none",
    });
    setVersionState({
      effectiveStartMonth: nextMonthInputValue(),
      amount: currentVersion?.amount ? Number(currentVersion.amount).toFixed(2) : "",
      currency: currentVersion?.currency ?? data?.workspaceCurrency ?? "ILS",
      normalizationMode: currentVersion?.normalizationMode ?? "none",
    });
  }, [data?.workspaceCurrency, selectedEntry]);

  async function handleCreateRecurringEntry() {
    setError(null);
    setMessage(null);

    const response = await fetch("/api/recurring", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...createState,
        personalOwnerMemberId: createState.personalOwnerMemberId || null,
        payerMemberId: createState.payerMemberId || null,
        receivedByMemberId: createState.receivedByMemberId || null,
        category: createState.category,
        categoryId: createState.categoryId || null,
        effectiveStartMonth: `${createState.effectiveStartMonth}-01`,
        amount: Number(createState.amount),
        recurrenceRule: "monthly",
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "Could not create the recurring entry.");
      return;
    }

    await loadPage();
    setCreateState((current) => ({
      ...initialCreateState,
      currency: current.currency,
    }));
    setMessage(
      createState.effectiveStartMonth <= todayMonthInputValue()
        ? `Rule saved. Reports include it through ${monthLabel(currentMonthString())}.`
        : `Rule saved. It will start in ${monthLabel(createState.effectiveStartMonth)}.`,
    );
    setIsCreateModalOpen(false);
  }

  async function handleSaveRecurringEntry(options?: { skipConfirm?: boolean }) {
    if (!selectedEntry || !editState) {
      return;
    }

    const previousStartMonth = openingVersion
      ? toMonthInputValue(openingVersion.effectiveStartMonth)
      : "";
    const startChanged = editState.startsMonth !== previousStartMonth;
    const startMovedLater = startChanged && editState.startsMonth > previousStartMonth;
    const amountChanged = Boolean(
      currentVersion &&
        moneyFieldsChanged(currentVersion, {
          amount: editState.amount,
          currency: editState.currency,
          normalizationMode: editState.normalizationMode,
        }),
    );
    const amountTouchesHistory = Boolean(
      amountChanged &&
        currentVersion &&
        currentVersion.effectiveStartMonth <= currentMonthString(),
    );

    if (!options?.skipConfirm && (startMovedLater || amountTouchesHistory)) {
      const lines = [
        startMovedLater
          ? `Moving Starts later takes months before ${monthLabel(editState.startsMonth)} out of reports.`
          : null,
        amountTouchesHistory && currentVersion
          ? `The amount will update ${versionReportsRangeLabel(currentVersion)} in reports.`
          : null,
      ].filter((line): line is string => Boolean(line));

      setConfirmDialog({
        kind: "save-rule",
        title: startMovedLater && amountTouchesHistory
          ? "Update start and amount?"
          : startMovedLater
            ? "Move the start month?"
            : "Update this amount in reports?",
        description: lines.join(" "),
      });
      return;
    }

    if (!options?.skipConfirm) {
      startSavingEdit(() => void handleSaveRecurringEntry({ skipConfirm: true }));
      return;
    }

    setError(null);
    setMessage(null);
    setConfirmDialog(null);

    const response = await fetch(`/api/recurring/${selectedEntry.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: editState.title,
        eventKind: editState.eventKind,
        personalOwnerMemberId: editState.personalOwnerMemberId || null,
        payerMemberId: editState.payerMemberId || null,
        receivedByMemberId: editState.receivedByMemberId || null,
        classificationType: editState.classificationType,
        splitForSettlement: editState.splitForSettlement,
        category: editState.category,
        categoryId: editState.categoryId || null,
        active: editState.active,
        effectiveStartMonth: `${editState.startsMonth}-01`,
        versionUpdate: amountChanged && currentVersion ? {
          versionId: currentVersion.id,
          amount: Number(editState.amount),
          currency: editState.currency,
          normalizationMode: editState.normalizationMode,
          notes: currentVersion.notes,
        } : undefined,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "Could not update the recurring entry.");
      return;
    }

    await loadPage();
    setIsEditModalOpen(false);
    setMessage(
      !editState.active
        ? "Rule paused. Current and future months were removed from reports."
        : startChanged && amountChanged
          ? `Rule updated. It now starts in ${monthLabel(editState.startsMonth)}, and the amount is updated.`
          : startChanged
            ? `Rule updated. It now starts in ${monthLabel(editState.startsMonth)}.`
            : amountChanged
              ? "Amount updated."
              : "Rule updated.",
    );
  }

  async function handleCreateVersion() {
    if (!selectedEntry) {
      return;
    }

    setError(null);
    setMessage(null);

    const response = await fetch(`/api/recurring/${selectedEntry.id}/versions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ...versionState,
        effectiveStartMonth: `${versionState.effectiveStartMonth}-01`,
        amount: Number(versionState.amount),
        recurrenceRule: "monthly",
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "Could not create the future version.");
      return;
    }

    await loadPage();
    setMessage(
      `Amount change saved. From ${monthLabel(versionState.effectiveStartMonth)} onward, reports will use the new amount.`,
    );
  }

  async function handleUpdateVersion(options?: { skipConfirm?: boolean }) {
    if (!selectedEntry || !editingVersionId || !versionEditState) {
      return;
    }

    const version = selectedEntry.versions.find((candidate) => candidate.id === editingVersionId);

    if (!version) {
      return;
    }

    if (!options?.skipConfirm && version.effectiveStartMonth <= currentMonthString()) {
      setConfirmDialog({
        kind: "update-version",
        versionId: version.id,
        title: "Update this amount in reports?",
        description: `This will update ${versionReportsRangeLabel(version)} in reports.`,
      });
      return;
    }

    if (!options?.skipConfirm) {
      startSavingVersionEdit(() => void handleUpdateVersion({ skipConfirm: true }));
      return;
    }

    setError(null);
    setMessage(null);
    setConfirmDialog(null);

    const response = await fetch(
      `/api/recurring/${selectedEntry.id}/versions/${editingVersionId}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: Number(versionEditState.amount),
          currency: versionEditState.currency,
          normalizationMode: versionEditState.normalizationMode,
          notes: version.notes,
        }),
      },
    );
    const payload = (await response.json().catch(() => ({}))) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "Could not update that amount.");
      return;
    }

    setEditingVersionId(null);
    setVersionEditState(null);
    await loadPage();
    setMessage(`Amount updated for ${versionReportsRangeLabel(version)}.`);
  }

  async function handleDeleteVersion(
    version: RecurringEntryVersionItem,
    options?: { skipConfirm?: boolean },
  ) {
    if (!selectedEntry) {
      return;
    }

    if (!options?.skipConfirm) {
      setConfirmDialog({
        kind: "delete-version",
        versionId: version.id,
        title: "Remove this amount change?",
        description: `Remove the ${formatMoneyDisplay(version.amount, version.currency)} change from ${monthLabel(version.effectiveStartMonth)}? Reports will keep the previous amount.`,
      });
      return;
    }

    setError(null);
    setMessage(null);
    setConfirmDialog(null);

    const response = await fetch(
      `/api/recurring/${selectedEntry.id}/versions/${version.id}`,
      {
        method: "DELETE",
      },
    );
    const payload = (await response.json().catch(() => ({}))) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "Could not remove that amount change.");
      return;
    }

    if (editingVersionId === version.id) {
      setEditingVersionId(null);
      setVersionEditState(null);
    }

    await loadPage();
    setMessage(
      `Amount change removed. From ${monthLabel(version.effectiveStartMonth)} onward, reports use the previous amount.`,
    );
  }

  async function handleDeleteRecurringEntry(options?: { skipConfirm?: boolean }) {
    if (!selectedEntry) {
      return;
    }

    if (!options?.skipConfirm) {
      setConfirmDialog({
        kind: "delete-rule",
      });
      return;
    }

    setError(null);
    setMessage(null);
    setConfirmDialog(null);

    const response = await fetch(`/api/recurring/${selectedEntry.id}`, {
      method: "DELETE",
    });
    const payload = (await response.json().catch(() => ({}))) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "Could not delete the recurring entry.");
      return;
    }

    setIsEditModalOpen(false);
    await loadPage();
    setMessage("Rule deleted.");
  }


  function runConfirmDialog(dialog: RecurringConfirm) {
    if (dialog.kind === "save-rule") {
      startSavingEdit(() => void handleSaveRecurringEntry({ skipConfirm: true }));
      return;
    }

    if (dialog.kind === "delete-rule") {
      startDeleting(() => void handleDeleteRecurringEntry({ skipConfirm: true }));
      return;
    }

    if (dialog.kind === "update-version") {
      startSavingVersionEdit(() => void handleUpdateVersion({ skipConfirm: true }));
      return;
    }

    const version = selectedEntry?.versions.find((candidate) => candidate.id === dialog.versionId);
    if (!version) {
      setConfirmDialog(null);
      return;
    }

    startDeletingVersion(() => void handleDeleteVersion(version, { skipConfirm: true }));
  }


  return (
    <section className="stack recurring-sections">
      {error && !isEditModalOpen ? <p className="status error" aria-live="assertive">{error}</p> : null}
      {message ? <p className="status success" aria-live="polite">{message}</p> : null}

      <section className="two-up">
        <AddRecurringRuleModal
          open={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          data={data}
          createState={createState}
          setCreateState={setCreateState}
          isSaving={isSavingCreate}
          onSave={() => startSavingCreate(() => void handleCreateRecurringEntry())}
        />

        <RecurringThisMonthTable generatedEntries={data?.generatedEntries} />
      </section>

      <section className="recurring-layout">
        <RecurringRuleList
          entries={data?.recurringEntries}
          selectedEntryId={selectedEntryId}
          isLoading={isLoading}
          onAddRule={() => setIsCreateModalOpen(true)}
          onSelectRule={(entryId) => {
            setSelectedEntryId(entryId);
            setIsEditModalOpen(true);
          }}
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
          currentVersion={currentVersion}
          nextAmountVersion={nextAmountVersion}
          latestAllowedStartMonth={latestAllowedStartMonth}
          isSavingEdit={isSavingEdit}
          isDeleting={isDeleting}
          isSavingVersion={isSavingVersion}
          onSave={() => void handleSaveRecurringEntry()}
          onDelete={() => void handleDeleteRecurringEntry()}
          onCreateVersion={() => startSavingVersion(() => void handleCreateVersion())}
        >
          {selectedEntry ? (
            <AmountTimeline
              entry={selectedEntry}
              data={data}
              editingVersionId={editingVersionId}
              setEditingVersionId={setEditingVersionId}
              versionEditState={versionEditState}
              setVersionEditState={setVersionEditState}
              isSavingVersionEdit={isSavingVersionEdit}
              isDeletingVersion={isDeletingVersion}
              onUpdateVersion={() => void handleUpdateVersion()}
              onDeleteVersion={(version) => void handleDeleteVersion(version)}
            />
          ) : null}
        </RecurringRuleEditor>
        <RecurringConfirmDialog
          dialog={confirmDialog}
          ruleTitle={selectedEntry?.title}
          pending={{ isSavingEdit, isSavingVersionEdit, isDeleting, isDeletingVersion }}
          onClose={() => setConfirmDialog(null)}
          onConfirm={runConfirmDialog}
        />
      </section>
    </section>
  );
}
