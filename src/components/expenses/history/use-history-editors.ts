import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  createAllocationFormState,
  emptyAllocationForm,
  type AllocationFormState,
} from "@/components/expenses/allocation-editor";
import { memberAttributionForClassificationType } from "@/components/expenses/member-attribution-fields";
import {
  classificationIsReportable,
  type ClassificationType,
} from "@/features/expenses/constants";
import { type OneTimeManualEntryEventKind } from "@/features/manual-entries/constants";

import {
  allocationSuccessMessage,
  createInitialManualEntryFormState,
  emptyClassificationForm,
  manualEntryFormIsComplete,
  manualEntrySavedMessage,
  manualEntryToFormState,
  type ClassificationFormState,
  type ManualEntryFormState,
} from "./history-form-state";
import type {
  AllocationMutationResponse,
  ClassificationMutationResponse,
  ManualEntryMutationResponse,
} from "./history-types";
import type { HistoryQueryState } from "./use-history-query";

function findVisibleManualEntryRow(manualEntryId: string) {
  return Array.from(
    document.querySelectorAll<HTMLElement>(`[data-manual-entry-id="${manualEntryId}"]`),
  ).find((row) => row.offsetParent !== null);
}

export function useHistoryEditors(query: HistoryQueryState) {
  const {
    transactions,
    oneTimeManualEntries,
    monthFilter,
    selectedManualEntryId,
    setSelectedManualEntryId,
    selectedTransactionId,
    setSelectedTransactionId,
    setError,
    loadExpenses,
    showSavedEntryMonth,
  } = query;
  const loadExpensesRef = useRef(loadExpenses);
  useEffect(() => {
    loadExpensesRef.current = loadExpenses;
  });
  const [manualEntryForm, setManualEntryForm] = useState<ManualEntryFormState>(() =>
    createInitialManualEntryFormState(monthFilter),
  );
  const [manualEntryAllocationForm, setManualEntryAllocationForm] =
    useState<AllocationFormState>(emptyAllocationForm);
  const [transactionAllocationForm, setTransactionAllocationForm] =
    useState<AllocationFormState>(emptyAllocationForm);
  const [isManualEntryModalOpen, setIsManualEntryModalOpen] = useState(false);
  const [isAllocationModalOpen, setIsAllocationModalOpen] = useState(false);
  const [isClassificationModalOpen, setIsClassificationModalOpen] = useState(false);
  const [classificationForm, setClassificationForm] =
    useState<ClassificationFormState>(emptyClassificationForm);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<string | null>(null);
  const [isSavingManualEntry, startSavingManualEntry] = useTransition();
  const [isDeletingManualEntry, startDeletingManualEntry] = useTransition();
  const [isSavingManualAllocation, startSavingManualAllocation] = useTransition();
  const [isSavingTransactionAllocation, startSavingTransactionAllocation] = useTransition();
  const [justSavedManualEntryId, setJustSavedManualEntryId] = useState<string | null>(null);
  const [savedEntryMonth, setSavedEntryMonth] = useState<string | null>(null);

  const selectedManualEntry =
    oneTimeManualEntries.find((entry) => entry.id === selectedManualEntryId) ?? null;
  const deleteConfirmationEntry =
    oneTimeManualEntries.find((entry) => entry.id === deleteConfirmationId) ?? null;
  const selectedTransaction =
    transactions.find((transaction) => transaction.id === selectedTransactionId) ?? null;

  const monthFilterRef = useRef(monthFilter);
  useEffect(() => {
    monthFilterRef.current = monthFilter;
  }, [monthFilter]);

  useEffect(() => {
    setManualEntryForm(
      selectedManualEntry
        ? manualEntryToFormState(selectedManualEntry)
        : createInitialManualEntryFormState(monthFilterRef.current),
    );
    setManualEntryAllocationForm(
      selectedManualEntry
        ? createAllocationFormState({
            allocation: selectedManualEntry.allocation,
            sourceDate: selectedManualEntry.eventDate,
            totalAmount: selectedManualEntry.normalizedAmount,
          })
        : emptyAllocationForm,
    );
  }, [selectedManualEntry]);

  useEffect(() => {
    if (!justSavedManualEntryId) {
      return;
    }

    const row = findVisibleManualEntryRow(justSavedManualEntryId);
    if (!row) {
      return;
    }

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "center",
    });

    const timeout = window.setTimeout(() => {
      setJustSavedManualEntryId((current) =>
        current === justSavedManualEntryId ? null : current,
      );
    }, 800);

    return () => window.clearTimeout(timeout);
  }, [justSavedManualEntryId, oneTimeManualEntries]);

  useEffect(() => {
    setTransactionAllocationForm(
      selectedTransaction
        ? createAllocationFormState({
            allocation: selectedTransaction.allocation,
            sourceDate: selectedTransaction.transactionDate,
            totalAmount: selectedTransaction.normalizedAmount,
          })
        : emptyAllocationForm,
    );
  }, [selectedTransaction]);

  useEffect(() => {
    const classification = selectedTransaction?.classification;
    const accountOwnerMemberId = selectedTransaction?.accountOwnerMemberId ?? "";
    setClassificationForm(
      classification
        ? {
            classificationType: classification.classificationType,
            category: classification.category ?? "",
            categoryId: classification.categoryId ?? "",
            personalOwnerMemberId:
              classification.personalOwnerMemberId
              ?? (classification.classificationType === "personal" ? accountOwnerMemberId : ""),
            paidByMemberId: accountOwnerMemberId || classification.paidByMemberId || "",
            receivedByMemberId:
              accountOwnerMemberId || classification.receivedByMemberId || "",
            splitForSettlement: Boolean(classification.splitForSettlement),
          }
        : emptyClassificationForm,
    );
  }, [selectedTransaction]);

  useEffect(() => {
    if (
      selectedTransactionId &&
      !transactions.some((transaction) => transaction.id === selectedTransactionId)
    ) {
      setSelectedTransactionId(null);
    }
  }, [selectedTransactionId, setSelectedTransactionId, transactions]);

  function dismissStatus() {
    setError(null);
    setMessage(null);
    setSavedEntryMonth(null);
  }

  function startNewManualEntry() {
    setSelectedManualEntryId(null);
    setManualEntryForm(createInitialManualEntryFormState(monthFilter));
    setManualEntryAllocationForm(emptyAllocationForm);
    dismissStatus();
    setIsManualEntryModalOpen(true);
  }

  function openAllocationEditor(transactionId: string) {
    setSelectedTransactionId(transactionId);
    setIsAllocationModalOpen(true);
  }

  function openClassificationEditor(transactionId: string) {
    setSelectedTransactionId(transactionId);
    setIsClassificationModalOpen(true);
  }

  function changeClassificationType(classificationType: ClassificationType) {
    setClassificationForm((current) => ({
      ...current,
      classificationType,
      category: classificationIsReportable(classificationType) ? current.category : "",
      categoryId: classificationIsReportable(classificationType) ? current.categoryId : "",
      ...memberAttributionForClassificationType(
        classificationType,
        current,
        selectedTransaction?.accountOwnerMemberId ?? "",
      ),
      splitForSettlement: classificationType === "shared" ? current.splitForSettlement : false,
    }));
  }

  function handleManualEntryKindChange(eventKind: OneTimeManualEntryEventKind) {
    setManualEntryForm((current) => ({
      ...current,
      eventKind,
      classificationType:
        eventKind === "income"
          ? "income"
          : current.classificationType === "income"
            ? "shared"
            : current.classificationType,
      personalOwnerMemberId:
        eventKind === "income" ? "" : current.personalOwnerMemberId,
      payerMemberId:
        eventKind === "income" ? "" : current.payerMemberId,
      receivedByMemberId:
        eventKind === "income" ? current.receivedByMemberId : "",
      splitForSettlement:
        eventKind === "income" ? false : current.splitForSettlement,
    }));
  }

  async function submitManualEntry() {
    dismissStatus();

    if (!manualEntryFormIsComplete(manualEntryForm)) {
      return;
    }

    try {
      const response = await fetch(
        selectedManualEntry
          ? `/api/manual-entries/${selectedManualEntry.id}`
          : "/api/manual-entries",
        {
          method: selectedManualEntry ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: manualEntryForm.title,
            eventKind: manualEntryForm.eventKind,
            classificationType: manualEntryForm.classificationType,
            personalOwnerMemberId: manualEntryForm.personalOwnerMemberId || null,
            payerMemberId: manualEntryForm.payerMemberId || null,
            receivedByMemberId: manualEntryForm.receivedByMemberId || null,
            splitForSettlement: manualEntryForm.splitForSettlement,
            category: manualEntryForm.category,
            categoryId: manualEntryForm.categoryId || null,
            amount: Number(manualEntryForm.amount),
            eventDate: manualEntryForm.eventDate,
          }),
        },
      );
      const payload = (await response.json().catch(() => ({}))) as ManualEntryMutationResponse;

      if (!response.ok) {
        setError(payload.error ?? "Could not save the manual entry.");
        return;
      }

      const savedId = payload.manualEntryId ?? selectedManualEntry?.id ?? null;
      const entryMonth = manualEntryForm.eventDate.slice(0, 7);
      setJustSavedManualEntryId(savedId);
      setSavedEntryMonth(entryMonth);
      setMessage(
        manualEntrySavedMessage({
          title: manualEntryForm.title,
          eventKind: manualEntryForm.eventKind,
          eventDate: manualEntryForm.eventDate,
          isUpdate: Boolean(selectedManualEntry),
        }),
      );
      setIsManualEntryModalOpen(false);
      if (monthFilter !== entryMonth) {
        showSavedEntryMonth(entryMonth, savedId);
      } else {
        await loadExpenses({
          manualEntryId: savedId,
          transactionId: selectedTransactionId,
        });
      }
    } catch {
      setError("Could not save the manual entry.");
    }
  }

  async function deleteManualEntry(manualEntryId: string) {
    dismissStatus();
    setDeleteConfirmationId(null);
    setPendingDeleteId(manualEntryId);

    try {
      const response = await fetch(`/api/manual-entries/${manualEntryId}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as ManualEntryMutationResponse;

      setPendingDeleteId(null);

      if (!response.ok) {
        setError(payload.error ?? "Could not delete the manual entry.");
        return;
      }

      await loadExpenses({
        manualEntryId: selectedManualEntryId === manualEntryId ? null : selectedManualEntryId,
        transactionId: selectedTransactionId,
      });
      setMessage("Manual entry deleted.");
    } catch {
      setPendingDeleteId(null);
      setError("Could not delete the manual entry.");
    }
  }

  async function submitAllocationUpdate(input: {
    sourceId: string;
    sourceType: "transaction" | "manual";
    form: AllocationFormState;
  }): Promise<boolean> {
    dismissStatus();

    try {
      const response = await fetch("/api/transaction-allocations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sourceType: input.sourceType,
          sourceId: input.sourceId,
          reportingMode: input.form.reportingMode,
          allocationStrategy:
            input.form.reportingMode === "allocated_period"
              ? input.form.allocationStrategy
              : null,
          coverageStartDate:
            input.form.reportingMode === "allocated_period" &&
            input.form.allocationStrategy === "equal_split"
              ? input.form.coverageStartDate
              : null,
          coverageEndDate:
            input.form.reportingMode === "allocated_period" &&
            input.form.allocationStrategy === "equal_split"
              ? input.form.coverageEndDate
              : null,
          allocations:
            input.form.reportingMode === "allocated_period" &&
            input.form.allocationStrategy === "manual_split"
              ? input.form.allocations
              : null,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as AllocationMutationResponse;

      if (!response.ok) {
        setError(payload.error ?? "Could not save this allocation.");
        return false;
      }

      await loadExpenses({
        manualEntryId:
          input.sourceType === "manual" ? input.sourceId : selectedManualEntryId,
        transactionId:
          input.sourceType === "transaction" ? input.sourceId : selectedTransactionId,
      });
      setMessage(allocationSuccessMessage(input.form));
      return true;
    } catch {
      setError("Could not save this allocation.");
      return false;
    }
  }

  async function undoClassification(batchId: string) {
    try {
      const response = await fetch("/api/transaction-classifications/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId }),
      });
      const payload = (await response.json().catch(() => ({}))) as ClassificationMutationResponse;

      if (!response.ok) {
        toast.error(payload.error ?? "Could not undo the classification.");
        return;
      }

      await loadExpensesRef.current({ transactionId: null });
      toast.success("Classification restored.");
    } catch {
      toast.error("Could not undo the classification.");
    }
  }

  function announceClassificationSaved(undoBatchId: string) {
    toast.success("Classification saved.", {
      duration: 8000,
      action: {
        label: "Undo",
        onClick: () => {
          void undoClassification(undoBatchId);
        },
      },
    });
  }

  async function submitClassificationUpdate(): Promise<boolean> {
    if (!selectedTransaction || !classificationForm.classificationType) {
      setError("Choose a classification before saving.");
      return false;
    }

    if (
      classificationForm.classificationType === "personal"
      && !classificationForm.personalOwnerMemberId
      && !selectedTransaction.accountOwnerMemberId
    ) {
      setError("Choose whose personal expense this is before saving.");
      return false;
    }

    dismissStatus();

    try {
      const response = await fetch("/api/transaction-classifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionId: selectedTransaction.id,
          classificationType: classificationForm.classificationType,
          category: classificationForm.category || null,
          categoryId: classificationForm.categoryId || null,
          personalOwnerMemberId: classificationForm.personalOwnerMemberId || null,
          paidByMemberId: classificationForm.paidByMemberId || null,
          receivedByMemberId: classificationForm.receivedByMemberId || null,
          splitForSettlement: classificationForm.splitForSettlement,
          createRule: false,
          additionalTransactionIds: [],
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as ClassificationMutationResponse;

      if (!response.ok) {
        setError(payload.error ?? "Could not save this classification.");
        return false;
      }

      await loadExpenses({ transactionId: selectedTransaction.id });
      if (payload.undoBatchId) {
        announceClassificationSaved(payload.undoBatchId);
      } else {
        setMessage("Classification saved.");
      }
      return true;
    } catch {
      setError("Could not save this classification.");
      return false;
    }
  }

  function openManualEntryEditor(manualEntryId: string) {
    setSelectedManualEntryId(manualEntryId);
    setIsManualEntryModalOpen(true);
  }

  function saveManualEntry() {
    startSavingManualEntry(() => submitManualEntry());
  }

  function saveManualEntryAllocation() {
    if (!selectedManualEntry) return;
    startSavingManualAllocation(async () => {
      await submitAllocationUpdate({
        sourceId: selectedManualEntry.id,
        sourceType: "manual",
        form: manualEntryAllocationForm,
      });
    });
  }

  function removeManualEntry(manualEntryId: string) {
    startDeletingManualEntry(() => deleteManualEntry(manualEntryId));
  }

  function saveClassification() {
    void submitClassificationUpdate().then((saved) => {
      if (saved) setIsClassificationModalOpen(false);
    });
  }

  function saveTransactionAllocation() {
    if (!selectedTransaction) return;
    startSavingTransactionAllocation(() =>
      submitAllocationUpdate({
        sourceId: selectedTransaction.id,
        sourceType: "transaction",
        form: transactionAllocationForm,
      }).then((saved) => {
        if (saved) setIsAllocationModalOpen(false);
      }),
    );
  }

  return {
    selectedManualEntry,
    selectedTransaction,
    deleteConfirmationEntry,
    setDeleteConfirmationId,
    manualEntryForm,
    setManualEntryForm,
    manualEntryAllocationForm,
    setManualEntryAllocationForm,
    transactionAllocationForm,
    setTransactionAllocationForm,
    classificationForm,
    setClassificationForm,
    isManualEntryModalOpen,
    setIsManualEntryModalOpen,
    isAllocationModalOpen,
    setIsAllocationModalOpen,
    isClassificationModalOpen,
    setIsClassificationModalOpen,
    message,
    savedEntryMonth,
    pendingDeleteId,
    justSavedManualEntryId,
    isSavingManualEntry,
    isDeletingManualEntry,
    isSavingManualAllocation,
    isSavingTransactionAllocation,
    startNewManualEntry,
    openManualEntryEditor,
    openAllocationEditor,
    openClassificationEditor,
    changeClassificationType,
    handleManualEntryKindChange,
    saveManualEntry,
    saveManualEntryAllocation,
    removeManualEntry,
    saveClassification,
    saveTransactionAllocation,
  };
}

export type HistoryEditorsState = ReturnType<typeof useHistoryEditors>;
