import { useDeferredValue, useEffect, useRef, useState } from "react";

import {
  DEFAULT_HISTORY_PAGE_SIZE,
  HISTORY_ACCOUNT_ALL,
  isHistoryMonthUnresolved,
  parseHistoryQuery,
  resolveHistoryAccountId,
  serializeHistoryQuery,
} from "@/features/expenses/history-query";
import type {
  ExpenseTransactionItem,
  ExpensesPageData,
  WorkspaceMemberOption,
} from "@/features/expenses/types";
import type { OneTimeManualEntryItem } from "@/features/manual-entries/types";

import type {
  ExpensesResponse,
  LoadExpensesOptions,
  ReviewStatusFilter,
} from "./history-types";

export function useHistoryQuery(initialData: ExpensesPageData) {
  const [transactions, setTransactions] = useState<ExpenseTransactionItem[]>(
    initialData.transactions,
  );
  const [oneTimeManualEntries, setOneTimeManualEntries] = useState<OneTimeManualEntryItem[]>(
    initialData.oneTimeManualEntries,
  );
  const [members, setMembers] = useState<WorkspaceMemberOption[]>(initialData.members);
  const [categoryCatalog, setCategoryCatalog] = useState(initialData.categoryCatalog);
  const [pagination, setPagination] = useState(initialData.pagination);
  const [filterOptions, setFilterOptions] = useState(initialData.filterOptions);
  const [scope, setScope] = useState(initialData.scope);
  const [page, setPage] = useState(initialData.query.page);
  const [selectedManualEntryId, setSelectedManualEntryId] = useState<string | null>(null);
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(
    initialData.query.transactionId ?? null,
  );
  const [searchQuery, setSearchQuery] = useState(initialData.query.searchQuery);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<ReviewStatusFilter>(
    initialData.query.reviewStatus,
  );
  const [monthFilter, setMonthFilter] = useState(initialData.query.month);
  const [accountFilter, setAccountFilter] = useState(initialData.query.accountId);
  const [isUrlStateReady, setIsUrlStateReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingManualEntryIdRef = useRef<string | null>(null);
  const loadGenerationRef = useRef(0);
  const lastWrittenMonthRef = useRef<string | null>(null);
  const restoringFromPopRef = useRef(false);
  const accountsRef = useRef(initialData.filterOptions.accounts);
  const deferredSearchQuery = useDeferredValue(searchQuery);

  useEffect(() => {
    accountsRef.current = filterOptions.accounts;
  }, [filterOptions.accounts]);

  function applyExpensesData(
    data: ExpensesPageData,
    options?: LoadExpensesOptions,
  ) {
    setTransactions(data.transactions);
    setOneTimeManualEntries(data.oneTimeManualEntries);
    setMembers(data.members);
    setCategoryCatalog(data.categoryCatalog);
    setPagination(data.pagination);
    setFilterOptions(data.filterOptions);
    setScope(data.scope);
    setPage(data.query.page);
    setAccountFilter(data.query.accountId);
    setSelectedManualEntryId((current) => {
      if (options?.manualEntryId !== undefined) {
        return options.manualEntryId &&
          data.oneTimeManualEntries.some((entry) => entry.id === options.manualEntryId)
          ? options.manualEntryId
          : null;
      }

      return current && data.oneTimeManualEntries.some((entry) => entry.id === current)
        ? current
        : null;
    });
    setSelectedTransactionId((current) => {
      if (options?.transactionId !== undefined) {
        return options.transactionId &&
          data.transactions.some((transaction) => transaction.id === options.transactionId)
          ? options.transactionId
          : data.query.transactionId ?? null;
      }

      return current && data.transactions.some((transaction) => transaction.id === current)
        ? current
        : data.query.transactionId ?? data.transactions[0]?.id ?? null;
    });
  }

  function historySearchParams(overrides?: {
    page?: number;
    searchQuery?: string;
    transactionId?: string | null;
  }) {
    return serializeHistoryQuery("", {
      month: monthFilter,
      accountId: accountFilter,
      searchQuery: overrides?.searchQuery ?? searchQuery,
      reviewStatus: reviewStatusFilter,
      page: overrides?.page ?? page,
      pageSize: pagination.pageSize || DEFAULT_HISTORY_PAGE_SIZE,
      transactionId: overrides?.transactionId === undefined
        ? (selectedTransactionId ?? undefined)
        : (overrides.transactionId ?? undefined),
    });
  }

  async function loadExpenses(options?: LoadExpensesOptions) {
    const generation = ++loadGenerationRef.current;
    setError(null);

    try {
      const params = historySearchParams({
        transactionId: options?.transactionId,
      });
      const response = await fetch(`/api/expenses?${params}`);
      const data = (await response.json()) as ExpensesResponse;

      if (generation !== loadGenerationRef.current) return;

      if (!response.ok) {
        throw new Error(data.error ?? "Could not load transactions.");
      }

      applyExpensesData(
        {
          transactions: data.transactions ?? [],
          oneTimeManualEntries: data.oneTimeManualEntries ?? [],
          members: data.members ?? [],
          categories: data.categories ?? [],
          categoryCatalog: data.categoryCatalog ?? [],
          pagination: data.pagination ?? pagination,
          filterOptions: data.filterOptions ?? filterOptions,
          scope: data.scope ?? scope,
          query: data.query ?? {
            month: monthFilter,
            accountId: accountFilter,
            searchQuery,
            reviewStatus: reviewStatusFilter,
            page,
            pageSize: pagination.pageSize,
            transactionId: options?.transactionId ?? undefined,
          },
        },
        options,
      );
      if (options?.manualEntryId !== undefined) {
        pendingManualEntryIdRef.current = null;
      }
    } catch (loadError) {
      if (generation !== loadGenerationRef.current) return;
      setError(loadError instanceof Error ? loadError.message : "Could not load transactions.");
    } finally {
      if (generation === loadGenerationRef.current) setIsLoading(false);
    }
  }

  useEffect(() => {
    setTransactions(initialData.transactions);
    setOneTimeManualEntries(initialData.oneTimeManualEntries);
    setMembers(initialData.members);
    setCategoryCatalog(initialData.categoryCatalog);
    setPagination(initialData.pagination);
    setFilterOptions(initialData.filterOptions);
    setScope(initialData.scope);
    setPage(initialData.query.page);
    setSearchQuery(initialData.query.searchQuery);
    setReviewStatusFilter(initialData.query.reviewStatus);
    setMonthFilter(initialData.query.month);
    setAccountFilter(initialData.query.accountId);
    setSelectedManualEntryId(null);
    setSelectedTransactionId(initialData.query.transactionId ?? null);
    setError(null);
    setIsLoading(false);
  }, [initialData]);

  useEffect(() => {
    function restoreUrlState() {
      const state = parseHistoryQuery(new URLSearchParams(window.location.search));
      setSearchQuery(state.searchQuery);
      setReviewStatusFilter(state.reviewStatus);
      if (!isHistoryMonthUnresolved(state.month)) setMonthFilter(state.month);
      setAccountFilter(resolveHistoryAccountId(state.accountId, accountsRef.current));
      // On initial deep links the server may have located the focused row
      // beyond page 1 even though the URL did not explicitly specify a page.
      if (state.pageSpecified) setPage(state.page);
    }
    function onPopState() {
      restoringFromPopRef.current = true;
      restoreUrlState();
    }
    restoreUrlState();
    setIsUrlStateReady(true);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const previousServerQueryRef = useRef<string | null>(null);
  const previousServerFilterRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isUrlStateReady) return;
    const nextQuery = serializeHistoryQuery("", {
      month: monthFilter,
      accountId: accountFilter,
      searchQuery,
      reviewStatus: reviewStatusFilter,
      page,
      pageSize: pagination.pageSize || DEFAULT_HISTORY_PAGE_SIZE,
      transactionId: selectedTransactionId ?? undefined,
    });
    const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}`;
    const currentQuery = window.location.search.startsWith("?")
      ? window.location.search.slice(1)
      : window.location.search;
    if (nextQuery === currentQuery) {
      lastWrittenMonthRef.current = monthFilter;
      restoringFromPopRef.current = false;
      return;
    }
    const monthChanged =
      lastWrittenMonthRef.current !== null && lastWrittenMonthRef.current !== monthFilter;
    if (monthChanged && !restoringFromPopRef.current) {
      window.history.pushState(null, "", nextUrl);
    } else {
      window.history.replaceState(null, "", nextUrl);
    }
    lastWrittenMonthRef.current = monthFilter;
    restoringFromPopRef.current = false;
  }, [
    accountFilter,
    isUrlStateReady,
    monthFilter,
    page,
    pagination.pageSize,
    reviewStatusFilter,
    searchQuery,
    selectedTransactionId,
  ]);

  useEffect(() => {
    if (!isUrlStateReady) return;
    const filterSignature = JSON.stringify({
      searchQuery: deferredSearchQuery,
      monthFilter,
      accountFilter,
      reviewStatusFilter,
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
    void loadExpenses({
      transactionId: selectedTransactionId,
      ...(pendingManualEntryIdRef.current
        ? { manualEntryId: pendingManualEntryIdRef.current }
        : {}),
    });
    // Filter changes refetch the scoped page; selected row changes only update the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountFilter, deferredSearchQuery, isUrlStateReady, monthFilter, page, reviewStatusFilter]);

  function changeHistoryMonth(next: string) {
    setMonthFilter(next);
    setPage(1);
  }

  function showSavedEntryMonth(month: string, manualEntryId: string | null) {
    pendingManualEntryIdRef.current = manualEntryId;
    changeHistoryMonth(month);
  }

  function clearHistoryFilters() {
    setSearchQuery("");
    setReviewStatusFilter("all");
    setAccountFilter(HISTORY_ACCOUNT_ALL);
    setPage(1);
  }

  return {
    transactions,
    oneTimeManualEntries,
    members,
    categoryCatalog,
    pagination,
    filterOptions,
    scope,
    setPage,
    searchQuery,
    setSearchQuery,
    reviewStatusFilter,
    setReviewStatusFilter,
    monthFilter,
    accountFilter,
    setAccountFilter,
    selectedManualEntryId,
    setSelectedManualEntryId,
    selectedTransactionId,
    setSelectedTransactionId,
    isLoading,
    error,
    setError,
    loadExpenses,
    changeHistoryMonth,
    showSavedEntryMonth,
    clearHistoryFilters,
  };
}

export type HistoryQueryState = ReturnType<typeof useHistoryQuery>;
