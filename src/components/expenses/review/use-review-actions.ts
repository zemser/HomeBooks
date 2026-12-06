import {
  memberAttributionForClassificationType,
} from "@/components/expenses/member-attribution-fields";
import {
  defaultReviewFilterState,
  REVIEW_IMPORT_ALL,
} from "@/features/expenses/review-filtering";
import type { ClassificationType } from "@/features/expenses/constants";

import {
  emptyBulkForm,
  type ActiveFilterKey,
  type BulkFormState,
} from "./review-types";
import type { ReviewSelection, ReviewWorkspaceState } from "./review-workspace-types";

export function useReviewActions(
  state: ReviewWorkspaceState,
  selection: ReviewSelection,
  isStacked: boolean,
) {
  const {
    queue,
    setQueue,
    setCategories,
    categoryCatalog,
    setCategoryCatalog,
    setSummary,
    setPagination,
    setPage,
    setSelectedTransactionId,
    singleForm,
    setSingleForm,
    setBulkForm,
    setIsBulkModalOpen,
    setMessage,
    setSearchQuery,
    setMonthFilter,
    setImportFilter,
    setAccountFilter,
    setMinimumAmount,
    setMaximumAmount,
    setSort,
    setView,
    setBulkFormGeneration,
    selectedIdsRef,
    preserveBulkFormOnCloseRef,
    setMarkedIds,
  } = state;
  const {
    selectedTransaction,
    visibleQueue,
    allQueueIds,
    allVisibleSelected,
    defaultImportId,
    bulkAccountOwnerMemberId,
  } = selection;

  function toggleSelectedTransaction(transactionId: string) {
    const current = selectedIdsRef.current;
    const isMarked = current.includes(transactionId);
    const next = isMarked
      ? current.filter((value) => value !== transactionId)
      : [...current, transactionId];
    setMarkedIds(next);
    setSelectedTransactionId(transactionId);
    if ((!isMarked && current.length === 0) || next.length === 0) {
      replaceBulkForm(emptyBulkForm);
    }
  }

  function toggleAllVisible() {
    if (allVisibleSelected) {
      setMarkedIds([]);
      replaceBulkForm(emptyBulkForm);
      return;
    }
    const startingEmpty = selectedIdsRef.current.length === 0;
    setMarkedIds(allQueueIds);
    if (startingEmpty) replaceBulkForm(emptyBulkForm);
  }

  function clearFilters() {
    setSearchQuery(defaultReviewFilterState.searchQuery);
    setMonthFilter(defaultReviewFilterState.month);
    setImportFilter(defaultImportId);
    setAccountFilter(defaultReviewFilterState.accountId);
    setMinimumAmount(defaultReviewFilterState.minimumAmount);
    setMaximumAmount(defaultReviewFilterState.maximumAmount);
    setSort(defaultReviewFilterState.sort);
    setView(defaultReviewFilterState.view);
  }

  function selectImportForReview(importId: string) {
    setImportFilter(importId);
    setPage(1);
    setMarkedIds([]);
    replaceBulkForm(emptyBulkForm);
    setIsBulkModalOpen(false);
  }

  function removeReviewedTransactions(transactionIds: string[]) {
    const reviewedIds = new Set(transactionIds);
    const nextTransactionId = queue.find((transaction) => !reviewedIds.has(transaction.id))?.id ?? null;

    setQueue((current) => current.filter((transaction) => !reviewedIds.has(transaction.id)));
    setMarkedIds(selectedIdsRef.current.filter((transactionId) => !reviewedIds.has(transactionId)));
    setSelectedTransactionId((current) =>
      reviewedIds.has(current ?? "") ? nextTransactionId : current,
    );
    setSummary((current) => ({
      ...current,
      reviewedCount: current.reviewedCount + transactionIds.length,
      queueCount: Math.max(current.queueCount - transactionIds.length, 0),
      completionPercentage:
        current.totalTransactionCount === 0
          ? 100
          : Math.round(
              ((current.reviewedCount + transactionIds.length) / current.totalTransactionCount) * 100,
            ),
      selectedImport: current.selectedImport
        ? {
            ...current.selectedImport,
            reviewedCount: current.selectedImport.reviewedCount + transactionIds.length,
            remainingCount: Math.max(
              current.selectedImport.remainingCount - transactionIds.length,
              0,
            ),
          }
        : null,
    }));
    setPagination((current) => ({
      ...current,
      filteredCount: Math.max(current.filteredCount - transactionIds.length, 0),
      totalPages: Math.max(
        1,
        Math.ceil(
          Math.max(current.filteredCount - transactionIds.length, 0) / current.pageSize,
        ),
      ),
    }));
  }

  function clearFilter(key: ActiveFilterKey) {
    if (key === "search") setSearchQuery(defaultReviewFilterState.searchQuery);
    if (key === "month") setMonthFilter(defaultReviewFilterState.month);
    if (key === "import") setImportFilter(REVIEW_IMPORT_ALL);
    if (key === "account") setAccountFilter(defaultReviewFilterState.accountId);
    if (key === "minimum") setMinimumAmount(defaultReviewFilterState.minimumAmount);
    if (key === "maximum") setMaximumAmount(defaultReviewFilterState.maximumAmount);
    if (key === "sort") setSort(defaultReviewFilterState.sort);
    if (key === "view") setView(defaultReviewFilterState.view);
  }

  function categoryIdForName(name: string) {
    const canonicalName = name.trim().toLocaleLowerCase();
    return categoryCatalog.find(
      (category) => category.name.trim().toLocaleLowerCase() === canonicalName,
    )?.id ?? "";
  }

  async function createCategory(name: string) {
    const response = await fetch("/api/workspace-categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      id?: string;
      name?: string;
      error?: string;
    };
    if (!response.ok || !payload.id || !payload.name) {
      throw new Error(payload.error ?? "Could not create the category.");
    }
    setCategories((current) =>
      Array.from(new Set([...current, payload.name!])).sort((a, b) => a.localeCompare(b)),
    );
    const created = { id: payload.id, name: payload.name };
    setCategoryCatalog((current) => [...current.filter((item) => item.id !== created.id), created]);
    return created;
  }

  function changeSingleClassificationType(classificationType: ClassificationType) {
    setSingleForm((current) => ({
      ...current,
      classificationType,
      category: ["transfer", "ignore"].includes(classificationType) ? "" : current.category,
      categoryId: ["transfer", "ignore"].includes(classificationType) ? "" : current.categoryId,
      ...memberAttributionForClassificationType(
        classificationType,
        { ...current,
          personalOwnerMemberId: current.personalOwnerMemberId || selectedTransaction?.accountOwnerMemberId || "",
          receivedByMemberId: current.receivedByMemberId || selectedTransaction?.accountOwnerMemberId || "" },
        selectedTransaction?.accountOwnerMemberId ?? "",
      ),
      splitForSettlement: classificationType === "shared" ? current.splitForSettlement : false,
    }));
  }

  function acceptSuggestion() {
    const suggestion = selectedTransaction?.suggestion;
    if (!suggestion) return;
    setSingleForm((current) => ({
      ...current,
      classificationType: suggestion.classificationType,
      category: suggestion.category ?? "",
      categoryId: suggestion.categoryId ?? "",
      personalOwnerMemberId: suggestion.classificationType === "personal" ? selectedTransaction.accountOwnerMemberId ?? "" : "",
      paidByMemberId:
        ["personal", "shared"].includes(suggestion.classificationType) ? selectedTransaction.accountOwnerMemberId ?? "" : "",
      receivedByMemberId: suggestion.classificationType === "income" ? selectedTransaction.accountOwnerMemberId ?? "" : "",
      splitForSettlement: Boolean(suggestion.splitForSettlement),
    }));
    setMessage("Suggestion applied. Review it, then save when ready.");
  }

  function replaceBulkForm(next: BulkFormState) {
    setBulkForm(next);
    setBulkFormGeneration((generation) => generation + 1);
  }

  function openBulkClassification() {
    setIsBulkModalOpen(true);
  }

  function closeBulkClassification() {
    preserveBulkFormOnCloseRef.current = false;
    setIsBulkModalOpen(false);
    replaceBulkForm(emptyBulkForm);
  }

  function handleBulkDialogClose() {
    if (preserveBulkFormOnCloseRef.current) {
      preserveBulkFormOnCloseRef.current = false;
      setIsBulkModalOpen(false);
      return;
    }
    closeBulkClassification();
  }

  function clearMarks() {
    setMarkedIds([]);
    closeBulkClassification();
  }

  function selectSimilarTransactions() {
    const merchant = selectedTransaction?.merchantRaw?.trim();
    if (!merchant) return;
    const normalized = merchant.toLocaleLowerCase();
    const matchingIds = visibleQueue
      .filter((transaction) => transaction.merchantRaw?.trim().toLocaleLowerCase() === normalized)
      .map((transaction) => transaction.id);
    setMarkedIds(matchingIds);
    replaceBulkForm({
      classificationType: singleForm.classificationType,
      category: singleForm.category,
      categoryId: singleForm.categoryId,
      personalOwnerMemberId: singleForm.personalOwnerMemberId,
      paidByMemberId: singleForm.paidByMemberId,
      receivedByMemberId: singleForm.receivedByMemberId,
      splitForSettlement: singleForm.splitForSettlement,
    });
    if (isStacked) setIsBulkModalOpen(true);
  }

  function changeBulkClassificationType(classificationType: ClassificationType) {
    setBulkForm((current) => ({
      ...current,
      classificationType,
      ...memberAttributionForClassificationType(
        classificationType,
        current,
        bulkAccountOwnerMemberId ?? "",
      ),
      splitForSettlement: classificationType === "shared" ? current.splitForSettlement : false,
    }));
  }

  function createBulkCategory(name: string) {
    return createCategory(name).then((created) => {
      setBulkForm((current) => ({ ...current, category: created.name, categoryId: created.id }));
      return created.name;
    });
  }

  return {
    toggleSelectedTransaction,
    toggleAllVisible,
    clearFilters,
    selectImportForReview,
    removeReviewedTransactions,
    clearFilter,
    categoryIdForName,
    createCategory,
    changeSingleClassificationType,
    acceptSuggestion,
    replaceBulkForm,
    openBulkClassification,
    closeBulkClassification,
    handleBulkDialogClose,
    clearMarks,
    selectSimilarTransactions,
    changeBulkClassificationType,
    createBulkCategory,
  };
}
