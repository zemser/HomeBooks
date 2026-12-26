import { useCallback, useEffect } from "react";

import { serializeReviewFilterState, isReviewImportUnresolved } from "@/features/expenses/review-filtering";
import {
  DEFAULT_REVIEW_PAGE_SIZE,
  parseReviewQuery,
  type ReviewQuery,
} from "@/features/expenses/review-query";
import type { ReviewQueueResponse } from "@/features/expenses/types";

import { emptyBulkForm, emptyReviewSummary } from "./review-types";
import type { ReviewWorkspaceState } from "./use-review-workspace-state";

type ReviewQueueLoaderState = Pick<
  ReviewWorkspaceState,
  | "setQueue"
  | "setFocusTransaction"
  | "setMembers"
  | "setCategories"
  | "setCategoryCatalog"
  | "setRecentCategories"
  | "setSummary"
  | "pagination"
  | "setPagination"
  | "setFilterOptions"
  | "page"
  | "setPage"
  | "setSelectedTransactionId"
  | "setBulkForm"
  | "setIsLoading"
  | "setError"
  | "searchQuery"
  | "setSearchQuery"
  | "monthFilter"
  | "setMonthFilter"
  | "importFilter"
  | "setImportFilter"
  | "accountFilter"
  | "setAccountFilter"
  | "minimumAmount"
  | "setMinimumAmount"
  | "maximumAmount"
  | "setMaximumAmount"
  | "sort"
  | "setSort"
  | "view"
  | "setView"
  | "isUrlStateReady"
  | "setIsUrlStateReady"
  | "setBulkFormGeneration"
  | "deferredSearchQuery"
  | "previousServerQueryRef"
  | "previousServerFilterRef"
  | "selectedIdsRef"
  | "setMarkedIds"
>;

export function useReviewQueueLoader(
  {
    setQueue,
    setFocusTransaction,
    setMembers,
    setCategories,
    setCategoryCatalog,
    setRecentCategories,
    setSummary,
    pagination,
    setPagination,
    setFilterOptions,
    page,
    setPage,
    setSelectedTransactionId,
    setBulkForm,
    setIsLoading,
    setError,
    searchQuery,
    setSearchQuery,
    monthFilter,
    setMonthFilter,
    importFilter,
    setImportFilter,
    accountFilter,
    setAccountFilter,
    minimumAmount,
    setMinimumAmount,
    maximumAmount,
    setMaximumAmount,
    sort,
    setSort,
    view,
    setView,
    isUrlStateReady,
    setIsUrlStateReady,
    setBulkFormGeneration,
    deferredSearchQuery,
    previousServerQueryRef,
    previousServerFilterRef,
    selectedIdsRef,
    setMarkedIds,
  }: ReviewQueueLoaderState,
  {
    initialData,
    initialQuery,
    initialTransactionId,
  }: {
    initialData: ReviewQueueResponse;
    initialQuery: ReviewQuery;
    initialTransactionId: string | null;
  },
) {

  const applyQueueData = useCallback((data: ReviewQueueResponse, focusId?: string | null) => {
    setQueue(data.queue);
    setFocusTransaction(data.focusTransaction ?? null);
    setMembers(data.members);
    setCategories(data.categories);
    setCategoryCatalog(data.categoryCatalog);
    setRecentCategories(data.recentCategories);
    setSummary(data.summary);
    setPagination(data.pagination);
    setFilterOptions(data.filterOptions);
    setPage(data.pagination.page);
    const nextSelectedIds = selectedIdsRef.current.filter((transactionId) =>
      data.queue.some((transaction) => transaction.id === transactionId),
    );
    if (nextSelectedIds.length === 0 && selectedIdsRef.current.length > 0) {
      setBulkForm(emptyBulkForm);
      setBulkFormGeneration((generation) => generation + 1);
    }
    setMarkedIds(nextSelectedIds);
    setSelectedTransactionId((current) => {
      if (
        current &&
        (data.queue.some((transaction) => transaction.id === current) ||
          data.focusTransaction?.id === current)
      ) {
        return current;
      }

      if (focusId && data.focusTransaction?.id === focusId) {
        return focusId;
      }

      return data.focusTransaction?.id ?? data.queue[0]?.id ?? null;
    });
  }, [
    selectedIdsRef,
    setBulkForm,
    setBulkFormGeneration,
    setCategories,
    setCategoryCatalog,
    setFilterOptions,
    setFocusTransaction,
    setMarkedIds,
    setMembers,
    setPage,
    setPagination,
    setQueue,
    setRecentCategories,
    setSelectedTransactionId,
    setSummary,
  ]);

  const loadQueue = useCallback(async (
    focusId: string | null,
    requestedPage: number,
    requestedSearch: string,
    options?: { preserveCurrentDataOnError?: boolean },
  ) => {
    setError(null);

    try {
      const search = serializeReviewFilterState("", {
        searchQuery: requestedSearch,
        month: monthFilter,
        importId: importFilter,
        accountId: accountFilter,
        minimumAmount,
        maximumAmount,
        sort,
        view,
      });
      const params = new URLSearchParams(search);
      if (requestedPage > 1) params.set("page", String(requestedPage));
      params.set("pageSize", String(pagination.pageSize || DEFAULT_REVIEW_PAGE_SIZE));
      if (focusId) params.set("transactionId", focusId);
      const response = await fetch(`/api/imports/review?${params.toString()}`);
      const data = (await response.json()) as ReviewQueueResponse & { error?: string };

      if (!response.ok) {
        throw new Error(data.error ?? "Could not load the review queue.");
      }

      applyQueueData(data, focusId);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Could not load the review queue.",
      );
      if (!options?.preserveCurrentDataOnError) {
        setQueue([]);
        setFocusTransaction(null);
        setMembers([]);
        setSummary(emptyReviewSummary);
        setSelectedTransactionId(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, [
    accountFilter,
    applyQueueData,
    importFilter,
    maximumAmount,
    minimumAmount,
    monthFilter,
    pagination.pageSize,
    setError,
    setFocusTransaction,
    setIsLoading,
    setMembers,
    setQueue,
    setSelectedTransactionId,
    setSummary,
    sort,
    view,
  ]);

  useEffect(() => {
    setQueue(initialData.queue);
    setFocusTransaction(initialData.focusTransaction ?? null);
    setMembers(initialData.members);
    setCategories(initialData.categories);
    setCategoryCatalog(initialData.categoryCatalog);
    setRecentCategories(initialData.recentCategories);
    setSummary(initialData.summary);
    setPagination(initialData.pagination);
    setFilterOptions(initialData.filterOptions);
    setPage(initialData.pagination.page);
    setSearchQuery(initialQuery.searchQuery);
    setMonthFilter(initialQuery.month);
    setImportFilter(initialQuery.importId);
    setAccountFilter(initialQuery.accountId);
    setMinimumAmount(initialQuery.minimumAmount);
    setMaximumAmount(initialQuery.maximumAmount);
    setSort(initialQuery.sort);
    setView(initialQuery.view);
    setMarkedIds([]);
    setSelectedTransactionId(
      initialTransactionId ??
        initialData.focusTransaction?.id ??
        initialData.queue[0]?.id ??
        null,
    );
    setError(null);
    setIsLoading(false);
  }, [
    initialData,
    initialQuery,
    initialTransactionId,
    setAccountFilter,
    setCategories,
    setCategoryCatalog,
    setError,
    setFilterOptions,
    setFocusTransaction,
    setImportFilter,
    setIsLoading,
    setMarkedIds,
    setMaximumAmount,
    setMembers,
    setMinimumAmount,
    setMonthFilter,
    setPage,
    setPagination,
    setQueue,
    setRecentCategories,
    setSearchQuery,
    setSelectedTransactionId,
    setSort,
    setSummary,
    setView,
  ]);

  useEffect(() => {
    function restoreUrlState() {
      const state = parseReviewQuery(new URLSearchParams(window.location.search));
      setSearchQuery(state.searchQuery);
      setMonthFilter(state.month);
      if (!isReviewImportUnresolved(state.importId)) {
        setImportFilter(state.importId);
      }
      setAccountFilter(state.accountId);
      setMinimumAmount(state.minimumAmount);
      setMaximumAmount(state.maximumAmount);
      setSort(state.sort);
      setView(state.view);
      setPage(state.page);
    }
    restoreUrlState();
    setIsUrlStateReady(true);
    window.addEventListener("popstate", restoreUrlState);
    return () => window.removeEventListener("popstate", restoreUrlState);
  }, [
    setAccountFilter,
    setImportFilter,
    setIsUrlStateReady,
    setMaximumAmount,
    setMinimumAmount,
    setMonthFilter,
    setPage,
    setSearchQuery,
    setSort,
    setView,
  ]);

  useEffect(() => {
    if (!isUrlStateReady) return;
    const query = serializeReviewFilterState(window.location.search, {
      searchQuery,
      month: monthFilter,
      importId: importFilter,
      accountId: accountFilter,
      minimumAmount,
      maximumAmount,
      sort,
      view,
    });
    const params = new URLSearchParams(query);
    if (page > 1) params.set("page", String(page));
    else params.delete("page");
    const nextQuery = params.toString();
    const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}`;
    if (`${window.location.pathname}${window.location.search}` === nextUrl) return;
    // Keep Next's history state. Passing null makes the router treat this as a
    // new visit and refetch the page.
    window.history.replaceState(window.history.state, "", nextUrl);
  }, [accountFilter, importFilter, isUrlStateReady, maximumAmount, minimumAmount, monthFilter, page, searchQuery, sort, view]);

  useEffect(() => {
    if (!isUrlStateReady) return;
    const filterSignature = JSON.stringify({
      searchQuery: deferredSearchQuery,
      monthFilter,
      importFilter,
      accountFilter,
      minimumAmount,
      maximumAmount,
      sort,
      view,
    });
    const querySignature = `${filterSignature}:${page}`;
    if (previousServerQueryRef.current === null) {
      previousServerFilterRef.current = filterSignature;
      previousServerQueryRef.current = querySignature;
      return;
    }
    if (previousServerFilterRef.current !== filterSignature && page !== 1) {
      previousServerFilterRef.current = filterSignature;
      setPage(1);
      return;
    }
    if (previousServerQueryRef.current === querySignature) return;
    previousServerFilterRef.current = filterSignature;
    previousServerQueryRef.current = querySignature;
    setIsLoading(true);
    void loadQueue(initialTransactionId, page, deferredSearchQuery);
  }, [
    accountFilter,
    deferredSearchQuery,
    importFilter,
    initialTransactionId,
    isUrlStateReady,
    loadQueue,
    maximumAmount,
    minimumAmount,
    monthFilter,
    page,
    previousServerFilterRef,
    previousServerQueryRef,
    setIsLoading,
    setPage,
    sort,
    view,
  ]);

  return { loadQueue };
}

export type ReviewQueueLoader = ReturnType<typeof useReviewQueueLoader>;
