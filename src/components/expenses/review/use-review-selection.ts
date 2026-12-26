import { useEffect, useMemo } from "react";

import {
  createAllocationFormState,
  emptyAllocationForm,
} from "@/components/expenses/allocation-editor";
import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import { canSaveMerchantRule, merchantRuleAttributionNote } from "@/features/expenses/merchant-rules";
import {
  buildTransactionReportTargets,
} from "@/features/expenses/presentation";
import {
  hasActiveReviewFilters,
  isReviewImportUnresolved,
  REVIEW_IMPORT_ALL,
  REVIEW_IMPORT_UNRESOLVED,
  type ReviewSort,
  type ReviewView,
} from "@/features/expenses/review-filtering";

import { formatReviewReportMonth, getSelectedTransaction } from "./review-format";
import { emptySingleForm, type ActiveFilterKey } from "./review-types";
import type { ReviewWorkspaceState } from "./use-review-workspace-state";

type ReviewSelectionState = Pick<
  ReviewWorkspaceState,
  | "queue"
  | "focusTransaction"
  | "categories"
  | "summary"
  | "pagination"
  | "filterOptions"
  | "selectedTransactionId"
  | "setSelectedTransactionId"
  | "selectedIds"
  | "singleForm"
  | "setSingleForm"
  | "setAllocationForm"
  | "searchQuery"
  | "monthFilter"
  | "importFilter"
  | "accountFilter"
  | "minimumAmount"
  | "maximumAmount"
  | "sort"
  | "view"
>;

export function useReviewSelection({
  queue,
  focusTransaction,
  categories,
  summary,
  pagination,
  filterOptions,
  selectedTransactionId,
  setSelectedTransactionId,
  selectedIds,
  singleForm,
  setSingleForm,
  setAllocationForm,
  searchQuery,
  monthFilter,
  importFilter,
  accountFilter,
  minimumAmount,
  maximumAmount,
  sort,
  view,
}: ReviewSelectionState) {

  const selectedTransaction = getSelectedTransaction({
    queue,
    focusTransaction,
    selectedTransactionId,
  });
  const availableMonths = filterOptions.months;
  const availableImports = filterOptions.imports;
  const availableAccounts = filterOptions.accounts;
  const visibleQueue = queue;
  const allQueueIds = visibleQueue.map((transaction) => transaction.id);
  const allVisibleSelected =
    allQueueIds.length > 0 &&
    allQueueIds.every((transactionId) => selectedIds.includes(transactionId));
  const hasDefinedCategories = categories.length > 0;
  const defaultImportId = summary.remainingByImport[0]?.importId ?? REVIEW_IMPORT_UNRESOLVED;
  const filtersActive = hasActiveReviewFilters(
    {
      searchQuery,
      month: monthFilter,
      importId: importFilter,
      accountId: accountFilter,
      minimumAmount,
      maximumAmount,
      sort,
      view,
    },
    { defaultImportId },
  );
  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: ActiveFilterKey; label: string }> = [];
    if (searchQuery.trim()) chips.push({ key: "search", label: `Search: ${searchQuery.trim()}` });
    if (monthFilter !== "all") chips.push({ key: "month", label: `Month: ${formatReviewReportMonth(monthFilter)}` });
    if (
      importFilter !== REVIEW_IMPORT_ALL &&
      !isReviewImportUnresolved(importFilter) &&
      importFilter !== defaultImportId
    ) {
      chips.push({
        key: "import",
        label: `Import: ${availableImports.find((item) => item.id === importFilter)?.label ?? importFilter}`,
      });
    }
    if (accountFilter !== "all") {
      chips.push({
        key: "account",
        label: `Account: ${availableAccounts.find((item) => item.id === accountFilter)?.label ?? accountFilter}`,
      });
    }
    if (minimumAmount) chips.push({ key: "minimum", label: `Minimum: ${minimumAmount}` });
    if (maximumAmount) chips.push({ key: "maximum", label: `Maximum: ${maximumAmount}` });
    if (sort !== "newest") {
      const sortLabels: Record<ReviewSort, string> = {
        newest: "Newest first",
        oldest: "Oldest first",
        amount_desc: "Amount: high to low",
        amount_asc: "Amount: low to high",
        merchant: "Merchant A–Z",
      };
      chips.push({ key: "sort", label: `Sort: ${sortLabels[sort]}` });
    }
    if (view !== "all") {
      const viewLabels: Record<ReviewView, string> = {
        all: "All",
        suggested: "Suggested",
        no_suggestion: "No suggestion",
        repeated: "Repeated merchants",
        high_value: "High value",
      };
      chips.push({ key: "view", label: `View: ${viewLabels[view]}` });
    }
    return chips;
  }, [accountFilter, availableAccounts, availableImports, defaultImportId, importFilter, maximumAmount, minimumAmount, monthFilter, searchQuery, sort, view]);

  useEffect(() => {
    if (visibleQueue.length === 0) return;
    if (selectedTransactionId && visibleQueue.some((transaction) => transaction.id === selectedTransactionId)) return;
    if (focusTransaction?.id === selectedTransactionId) return;
    setSelectedTransactionId(visibleQueue[0]?.id ?? null);
  }, [focusTransaction?.id, selectedTransactionId, setSelectedTransactionId, visibleQueue]);

  useEffect(() => {
    if (!selectedTransaction) {
      setSingleForm(emptySingleForm);
      setAllocationForm(emptyAllocationForm);
      return;
    }

    const accountOwnerMemberId = selectedTransaction.accountOwnerMemberId ?? "";
    const classification = selectedTransaction.classification;
    setSingleForm({
      classificationType: classification?.classificationType ?? "",
      category: classification?.category ?? "",
      categoryId: classification?.categoryId ?? "",
      personalOwnerMemberId:
        classification?.personalOwnerMemberId
        ?? (classification?.classificationType && classification.classificationType !== "personal"
          ? ""
          : accountOwnerMemberId),
      paidByMemberId: accountOwnerMemberId || classification?.paidByMemberId || "",
      receivedByMemberId:
        accountOwnerMemberId || classification?.receivedByMemberId || "",
      splitForSettlement: Boolean(classification?.splitForSettlement),
      createRule: false,
      applyToSimilar: false,
    });

    setAllocationForm(
      createAllocationFormState({
        allocation: selectedTransaction.allocation,
        sourceDate: selectedTransaction.transactionDate,
        totalAmount: selectedTransaction.normalizedAmount,
      }),
    );
  }, [selectedTransaction, setAllocationForm, setSingleForm]);

  const selectedTransactionInQueue = Boolean(
    selectedTransaction && queue.some((transaction) => transaction.id === selectedTransaction.id),
  );
  const similarVisibleTransactionIds = selectedTransaction?.merchantRaw?.trim()
    ? visibleQueue
        .filter(
          (transaction) =>
            transaction.id !== selectedTransaction.id &&
            transaction.merchantRaw?.trim().toLocaleLowerCase() ===
              selectedTransaction.merchantRaw?.trim().toLocaleLowerCase(),
        )
        .map((transaction) => transaction.id)
    : [];
  const selectedQueueTransactions = queue.filter((transaction) => selectedIds.includes(transaction.id));
  const bulkLockPayerToAccount = selectedQueueTransactions.length > 0
    && selectedQueueTransactions.every((transaction) => Boolean(transaction.accountOwnerMemberId));
  const bulkAccountOwnerMemberId = selectedQueueTransactions.length > 0
    && selectedQueueTransactions.every(
      (transaction) => transaction.accountOwnerMemberId === selectedQueueTransactions[0]?.accountOwnerMemberId,
    )
    ? selectedQueueTransactions[0]?.accountOwnerMemberId ?? null
    : null;
  const selectedQueuePosition =
    selectedTransactionInQueue && selectedTransaction && visibleQueue.some((transaction) => transaction.id === selectedTransaction.id)
      ? visibleQueue.findIndex((transaction) => transaction.id === selectedTransaction.id) + 1
      : null;
  const selectedFilteredPosition = selectedQueuePosition
    ? (pagination.page - 1) * pagination.pageSize + selectedQueuePosition
    : null;
  const previousTransactionId = selectedQueuePosition && selectedQueuePosition > 1
    ? visibleQueue[selectedQueuePosition - 2]?.id
    : null;
  const nextTransactionId = selectedQueuePosition && selectedQueuePosition < visibleQueue.length
    ? visibleQueue[selectedQueuePosition]?.id
    : null;
  const ruleAttributionNote = singleForm.classificationType ? merchantRuleAttributionNote({
    classificationType: singleForm.classificationType,
    accountOwnerMemberId: selectedTransaction?.accountOwnerMemberId ?? null,
    personalOwnerMemberId:
      singleForm.personalOwnerMemberId || selectedTransaction?.accountOwnerMemberId || null,
    paidByMemberId:
      selectedTransaction?.accountOwnerMemberId || singleForm.paidByMemberId || null,
    receivedByMemberId:
      selectedTransaction?.accountOwnerMemberId || singleForm.receivedByMemberId || null,
  }) : null;
  const merchantCanCreateRule = canSaveMerchantRule({
    merchantRaw: selectedTransaction?.merchantRaw,
    classificationType: singleForm.classificationType,
  });
  const allocationEditable =
    selectedTransaction?.classification &&
    selectedTransaction.classification.classificationType !== "transfer" &&
    selectedTransaction.classification.classificationType !== "ignore";
  const selectedTransactionCurrencyState = selectedTransaction
    ? getCurrencyNormalizationDisplayState(selectedTransaction)
    : null;
  const selectedHistoryHref = selectedTransaction
    ? `/transactions/all?transactionId=${encodeURIComponent(selectedTransaction.id)}&month=${encodeURIComponent(selectedTransaction.transactionDate.slice(0, 7))}`
    : summary.latestTransactionMonth
      ? `/transactions/all?month=${encodeURIComponent(summary.latestTransactionMonth)}`
      : "/transactions/all";
  const queueClearHistoryHref = summary.latestTransactionMonth
    ? `/transactions/all?month=${encodeURIComponent(summary.latestTransactionMonth)}`
    : "/transactions/all";
  const selectedReportTargets = selectedTransaction
    ? buildTransactionReportTargets(selectedTransaction)
    : [];
  const queueClearReportHref = summary.latestTransactionMonth
    ? `/reports?month=${summary.latestTransactionMonth}&mode=payment_date`
    : "/reports";
  const queueClearReportLabel = summary.latestTransactionMonth
    ? `Open ${formatReviewReportMonth(summary.latestTransactionMonth)} report`
    : "Open reports";
  return {
    selectedTransaction,
    availableMonths,
    availableImports,
    availableAccounts,
    visibleQueue,
    allQueueIds,
    allVisibleSelected,
    hasDefinedCategories,
    defaultImportId,
    filtersActive,
    activeFilterChips,
    selectedTransactionInQueue,
    similarVisibleTransactionIds,
    selectedQueueTransactions,
    bulkLockPayerToAccount,
    bulkAccountOwnerMemberId,
    selectedQueuePosition,
    selectedFilteredPosition,
    previousTransactionId,
    nextTransactionId,
    ruleAttributionNote,
    merchantCanCreateRule,
    allocationEditable,
    selectedTransactionCurrencyState,
    selectedHistoryHref,
    queueClearHistoryHref,
    selectedReportTargets,
    queueClearReportHref,
    queueClearReportLabel,
  };
}

export type ReviewSelection = ReturnType<typeof useReviewSelection>;
