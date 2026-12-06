import { getTransactionMerchant } from "@/features/expenses/presentation";

import type {
  ReviewActions,
  ReviewQueueLoader,
  ReviewSelection,
  ReviewWorkspaceState,
} from "./review-workspace-types";

export function useReviewMutations(
  state: ReviewWorkspaceState,
  selection: ReviewSelection,
  { removeReviewedTransactions, closeBulkClassification }: Pick<
    ReviewActions,
    "removeReviewedTransactions" | "closeBulkClassification"
  >,
  { loadQueue }: ReviewQueueLoader,
  initialTransactionId: string | null,
) {
  const {
    queue,
    page,
    selectedIds,
    singleForm,
    bulkForm,
    allocationForm,
    setError,
    setMessage,
    lastUndo,
    setLastUndo,
    isUndoing,
    setIsUndoing,
    searchQuery,
    setIsSubmittingSingle,
    setIsSubmittingBulk,
    reviewWorkspaceRef,
    memberSelectRef,
    setMarkedIds,
  } = state;
  const {
    selectedTransaction,
    selectedTransactionInQueue,
    similarVisibleTransactionIds,
    merchantCanCreateRule,
  } = selection;

  async function stopSelectedRule() {
    if (!selectedTransaction) return;
    try {
      const response = await fetch("/api/transaction-classifications", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId: selectedTransaction.id }),
      });
      if (!response.ok) throw new Error("Could not stop this rule. Try again.");
      await loadQueue(selectedTransaction.id, page, searchQuery);
      setMessage("Rule stopped for future imports. Existing transactions are unchanged.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not stop this rule.");
    }
  }


  async function submitSingleClassification() {
    if (!selectedTransaction || !singleForm.classificationType) {
      setError("Choose a transaction and classification type before saving.");
      reviewWorkspaceRef.current
        ?.querySelector<HTMLInputElement>(".review-detail input[type='radio']")
        ?.focus();
      return;
    }
    if (
      singleForm.classificationType === "personal"
      && !singleForm.personalOwnerMemberId
      && !selectedTransaction.accountOwnerMemberId
    ) {
      setError("Choose whose personal expense this is before saving.");
      memberSelectRef.current?.focus();
      return;
    }

    setError(null);
    setMessage(null);

    const additionalTransactionIds = singleForm.applyToSimilar
      ? similarVisibleTransactionIds
      : [];
    const response = await fetch("/api/transaction-classifications", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        transactionId: selectedTransaction.id,
        classificationType: singleForm.classificationType,
        category: singleForm.category,
        categoryId: singleForm.categoryId || null,
        personalOwnerMemberId: singleForm.personalOwnerMemberId || null,
        paidByMemberId: singleForm.paidByMemberId || null,
        receivedByMemberId: singleForm.receivedByMemberId || null,
        splitForSettlement: singleForm.splitForSettlement,
        createRule: singleForm.createRule && merchantCanCreateRule,
        additionalTransactionIds,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string; undoBatchId?: string };

    if (!response.ok) {
      setError(data.error ?? "Could not save this classification.");
      return;
    }

    const reviewedTransactionIds = [selectedTransaction.id, ...additionalTransactionIds];
    const shouldKeepFocus =
      initialTransactionId === selectedTransaction.id || !selectedTransactionInQueue;

    const savedMerchant = getTransactionMerchant(selectedTransaction);
    const updatedCount = additionalTransactionIds.length + 1;
    if (!shouldKeepFocus) {
      removeReviewedTransactions(reviewedTransactionIds);
    }
    setMessage(
      singleForm.createRule
        ? `Classification and rule saved for ${savedMerchant}${updatedCount > 1 ? ` across ${updatedCount} transactions` : ""}.`
        : `Classification saved for ${savedMerchant}${updatedCount > 1 ? ` across ${updatedCount} transactions` : ""}.`,
    );
    setLastUndo(data.undoBatchId ? { batchId: data.undoBatchId, label: updatedCount > 1 ? `${updatedCount} transactions` : savedMerchant } : null);
    void loadQueue(shouldKeepFocus ? selectedTransaction.id : null, page, searchQuery, {
      preserveCurrentDataOnError: true,
    });
  }

  async function runSingleClassification() {
    setIsSubmittingSingle(true);
    try {
      await submitSingleClassification();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save this classification.");
    } finally {
      setIsSubmittingSingle(false);
    }
  }

  async function submitBulkClassification() {
    if (!bulkForm.classificationType) {
      setError("Choose a classification type before applying a bulk update.");
      return;
    }
    if (
      bulkForm.classificationType === "personal"
      && !bulkForm.personalOwnerMemberId
      && selectedIds.some((transactionId) => {
        const transaction = queue.find((item) => item.id === transactionId);
        return !transaction?.accountOwnerMemberId;
      })
    ) {
      setError("Choose whose personal expenses these are before applying the bulk update.");
      return;
    }

    if (selectedIds.length === 0) {
      setError("Select at least one queue row before applying a bulk update.");
      return;
    }

    setError(null);
    setMessage(null);

    const response = await fetch("/api/transaction-classifications/bulk", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        transactionIds: selectedIds,
        classificationType: bulkForm.classificationType,
        category: bulkForm.category,
        categoryId: bulkForm.categoryId || null,
        personalOwnerMemberId: bulkForm.personalOwnerMemberId || null,
        paidByMemberId: bulkForm.paidByMemberId || null,
        receivedByMemberId: bulkForm.receivedByMemberId || null,
        splitForSettlement: bulkForm.splitForSettlement,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string; undoBatchId?: string };

    if (!response.ok) {
      setError(data.error ?? "Could not apply the bulk classification.");
      return;
    }

    const reviewedTransactionIds = [...selectedIds];
    setMarkedIds([]);
    closeBulkClassification();
    removeReviewedTransactions(reviewedTransactionIds);
    setMessage(`Classification applied to ${reviewedTransactionIds.length} transactions.`);
    setLastUndo(data.undoBatchId ? { batchId: data.undoBatchId, label: `${reviewedTransactionIds.length} transactions` } : null);
    void loadQueue(null, page, searchQuery, { preserveCurrentDataOnError: true });
  }

  async function runBulkClassification() {
    setIsSubmittingBulk(true);
    try {
      await submitBulkClassification();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not apply the bulk classification.");
    } finally {
      setIsSubmittingBulk(false);
    }
  }

  async function undoLastClassification() {
    if (!lastUndo || isUndoing) return;
    setIsUndoing(true);
    setError(null);
    try {
      const response = await fetch("/api/transaction-classifications/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: lastUndo.batchId }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not undo the classification.");
      await loadQueue(null, page, searchQuery);
      setMessage(`Restored ${lastUndo.label}.`);
      setLastUndo(null);
    } catch (undoError) {
      setError(undoError instanceof Error ? undoError.message : "Could not undo the classification.");
    } finally {
      setIsUndoing(false);
    }
  }

  async function submitAllocationUpdate() {
    if (!selectedTransaction) {
      setError("Choose a transaction before saving its allocation.");
      return;
    }

    if (!selectedTransaction.classification) {
      setError("Save a classification before editing adjusted-period allocation.");
      return;
    }

    setError(null);
    setMessage(null);

    const response = await fetch("/api/transaction-allocations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sourceType: "transaction",
        sourceId: selectedTransaction.id,
        reportingMode: allocationForm.reportingMode,
        allocationStrategy:
          allocationForm.reportingMode === "allocated_period"
            ? allocationForm.allocationStrategy
            : null,
        coverageStartDate:
          allocationForm.reportingMode === "allocated_period" &&
          allocationForm.allocationStrategy === "equal_split"
            ? allocationForm.coverageStartDate
            : null,
        coverageEndDate:
          allocationForm.reportingMode === "allocated_period" &&
          allocationForm.allocationStrategy === "equal_split"
            ? allocationForm.coverageEndDate
            : null,
        allocations:
          allocationForm.reportingMode === "allocated_period" &&
          allocationForm.allocationStrategy === "manual_split"
            ? allocationForm.allocations
            : null,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };

    if (!response.ok) {
      setError(data.error ?? "Could not save this allocation.");
      return;
    }

    await loadQueue(selectedTransaction.id, page, searchQuery);
    setMessage(
      allocationForm.reportingMode === "allocated_period"
        ? "Adjusted-period allocation saved."
        : "Allocation reset to payment month.",
    );
  }

  return {
    stopSelectedRule,
    runSingleClassification,
    runBulkClassification,
    undoLastClassification,
    submitAllocationUpdate,
  };
}
