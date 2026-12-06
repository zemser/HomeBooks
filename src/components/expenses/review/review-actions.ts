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
import type { ReviewSelection } from "./use-review-selection";
import type { ReviewWorkspaceState } from "./use-review-workspace-state";

type ReviewActionsState = Pick<
  ReviewWorkspaceState,
  | "queue"
  | "setQueue"
  | "categoryCatalog"
  | "setSummary"
  | "setPagination"
  | "setPage"
  | "setSelectedTransactionId"
  | "singleForm"
  | "setSingleForm"
  | "setBulkForm"
  | "setIsBulkModalOpen"
  | "setMessage"
  | "setSearchQuery"
  | "setMonthFilter"
  | "setImportFilter"
  | "setAccountFilter"
  | "setMinimumAmount"
  | "setMaximumAmount"
  | "setSort"
  | "setView"
  | "setBulkFormGeneration"
  | "selectedIdsRef"
  | "preserveBulkFormOnCloseRef"
  | "setMarkedIds"
>;

type ReviewActionsSelection = Pick<
  ReviewSelection,
  | "selectedTransaction"
  | "visibleQueue"
  | "allQueueIds"
  | "allVisibleSelected"
  | "defaultImportId"
  | "bulkAccountOwnerMemberId"
>;

export function createReviewActions(
  {
    queue,
    setQueue,
    categoryCatalog,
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
  }: ReviewActionsState,
  {
    selectedTransaction,
    visibleQueue,
    allQueueIds,
    allVisibleSelected,
    defaultImportId,
    bulkAccountOwnerMemberId,
  }: ReviewActionsSelection,
  isStacked: boolean,
) {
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

  return {
    toggleSelectedTransaction,
    toggleAllVisible,
    clearFilters,
    selectImportForReview,
    removeReviewedTransactions,
    clearFilter,
    categoryIdForName,
    changeSingleClassificationType,
    acceptSuggestion,
    openBulkClassification,
    closeBulkClassification,
    handleBulkDialogClose,
    clearMarks,
    selectSimilarTransactions,
    changeBulkClassificationType,
  };
}

export type ReviewActions = ReturnType<typeof createReviewActions>;
