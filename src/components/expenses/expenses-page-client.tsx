"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useRef, useState, useTransition } from "react";

import { DatePicker } from "@/components/dates/date-picker";
import {
  AllocationEditor,
  createAllocationFormState,
  emptyAllocationForm,
  type AllocationFormState,
} from "@/components/expenses/allocation-editor";
import { ClassificationTypePicker } from "@/components/expenses/classification-type-picker";
import {
  emptyMemberAttributionFormValue,
  MemberAttributionFields,
  memberAttributionForClassificationType,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { Modal } from "@/components/shared/modal";
import { ImportSourceCell } from "@/components/shared/import-source-cell";
import { HistoryMonthNav } from "@/components/expenses/history-month-nav";
import { CategorySelect } from "@/components/workspaces/category-select";
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import { type ClassificationType } from "@/features/expenses/constants";
import {
  classificationsForEventKind,
  normalizeClassificationForEventKind,
} from "@/features/expenses/payer";
import {
  formatAllocationSummary,
  formatClassificationSummary,
  formatDecisionSourceLabel,
  formatManualEntryClassificationSummary,
  formatExpenseAmount,
  formatMoneyDisplay,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import {
  DEFAULT_HISTORY_PAGE_SIZE,
  HISTORY_ACCOUNT_ALL,
  historyMonthIsUnscoped,
  isHistoryAccountAll,
  isHistoryMonthUnresolved,
  parseHistoryQuery,
  resolveHistoryAccountId,
  serializeHistoryQuery,
  shouldShowHistoryManuals,
} from "@/features/expenses/history-query";
import type {
  ExpenseTransactionItem,
  ExpensesPageData,
  WorkspaceMemberOption,
} from "@/features/expenses/types";
import {
  ONE_TIME_MANUAL_ENTRY_EVENT_KINDS,
  type OneTimeManualEntryClassificationType,
  type OneTimeManualEntryEventKind,
} from "@/features/manual-entries/constants";
import type { OneTimeManualEntryItem } from "@/features/manual-entries/types";
import { formatYearMonthLabel } from "@/lib/dates/months";

type ExpensesPageClientProps = {
  initialData: ExpensesPageData;
};

type ExpensesResponse = Partial<ExpensesPageData> & {
  error?: string;
};

type ManualEntryMutationResponse = {
  manualEntryId?: string;
  error?: string;
};

type AllocationMutationResponse = {
  sourceId?: string;
  sourceType?: "transaction" | "manual";
  error?: string;
};

type ClassificationFormState = {
  classificationType: ClassificationType | "";
  category: string;
  categoryId: string;
  personalOwnerMemberId: string;
  paidByMemberId: string;
  receivedByMemberId: string;
  splitForSettlement: boolean;
};

type ClassificationMutationResponse = {
  error?: string;
};

type ManualEntryFormState = {
  title: string;
  eventKind: OneTimeManualEntryEventKind;
  classificationType: OneTimeManualEntryClassificationType;
  personalOwnerMemberId: string;
  payerMemberId: string;
  receivedByMemberId: string;
  splitForSettlement: boolean;
  category: string;
  categoryId: string;
  amount: string;
  eventDate: string;
};

type LoadExpensesOptions = {
  manualEntryId?: string | null;
  transactionId?: string | null;
};

type ReviewStatusFilter = "all" | "needs_review" | "reviewed" | "automatic";

const EXPENSE_CLASSIFICATION_OPTIONS: OneTimeManualEntryClassificationType[] = [
  "shared",
  "personal",
];
const INCOME_CLASSIFICATION_OPTIONS: OneTimeManualEntryClassificationType[] = ["income"];

const emptyClassificationForm: ClassificationFormState = {
  classificationType: "",
  category: "",
  categoryId: "",
  ...emptyMemberAttributionFormValue(),
  splitForSettlement: false,
};

function todayDateInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function defaultManualEntryDate(month: string) {
  const today = todayDateInputValue();
  if (historyMonthIsUnscoped(month) || today.startsWith(`${month}-`)) {
    return today;
  }

  return `${month}-01`;
}

function createInitialManualEntryFormState(month: string): ManualEntryFormState {
  return {
    title: "",
    eventKind: "expense",
    classificationType: "shared",
    personalOwnerMemberId: "",
    payerMemberId: "",
    receivedByMemberId: "",
    splitForSettlement: false,
    category: "",
    categoryId: "",
    amount: "",
    eventDate: defaultManualEntryDate(month),
  };
}

function manualEntryFormIsComplete(form: ManualEntryFormState) {
  const amount = Number(form.amount);
  const hasPersonalOwner =
    form.classificationType !== "personal" || Boolean(form.personalOwnerMemberId);

  return (
    form.title.trim().length > 0 &&
    Number.isFinite(amount) &&
    amount > 0 &&
    form.eventDate.trim().length > 0 &&
    hasPersonalOwner
  );
}

function manualEntryRequirementMessage(form: ManualEntryFormState) {
  if (manualEntryFormIsComplete(form)) return null;

  const missing: string[] = [];
  if (!form.title.trim()) missing.push("a title");
  if (!(Number(form.amount) > 0)) missing.push("an amount");
  if (!form.eventDate.trim()) missing.push("a date");
  const needsOwner =
    form.classificationType === "personal" && !form.personalOwnerMemberId;

  if (missing.length === 0 && needsOwner) {
    return "Choose whose personal expense this is to save.";
  }

  if (needsOwner) missing.push("a personal owner");
  if (missing.length === 0) return null;
  if (missing.length === 1) return `Add ${missing[0]} to save.`;

  const last = missing[missing.length - 1];
  return `Add ${missing.slice(0, -1).join(", ")} and ${last} to save.`;
}

function manualEntryToFormState(entry: OneTimeManualEntryItem): ManualEntryFormState {
  const classificationType = normalizeClassificationForEventKind(
    entry.eventKind,
    entry.classificationType,
  ) as OneTimeManualEntryClassificationType;

  return {
    title: entry.title,
    eventKind: entry.eventKind,
    classificationType,
    personalOwnerMemberId: entry.personalOwnerMemberId ?? "",
    payerMemberId: entry.payerMemberId ?? "",
    receivedByMemberId: entry.receivedByMemberId ?? "",
    splitForSettlement: Boolean(entry.splitForSettlement),
    category: entry.category ?? "",
    categoryId: entry.categoryId ?? "",
    amount: Number(entry.originalAmount).toFixed(2),
    eventDate: entry.eventDate,
  };
}

function listClassificationOptions(
  eventKind: OneTimeManualEntryEventKind,
): OneTimeManualEntryClassificationType[] {
  return classificationsForEventKind(eventKind, [
    ...EXPENSE_CLASSIFICATION_OPTIONS,
    ...INCOME_CLASSIFICATION_OPTIONS,
  ]);
}

function allocationSuccessMessage(form: AllocationFormState) {
  return form.reportingMode === "allocated_period"
    ? "Adjusted-period allocation saved."
    : "Allocation reset to payment month.";
}

function manualEntrySavedMessage(input: {
  title: string;
  eventKind: OneTimeManualEntryEventKind;
  eventDate: string;
  isUpdate: boolean;
}) {
  const month = formatYearMonthLabel(input.eventDate.slice(0, 7));
  const quotedTitle = input.title.trim() ? `“${input.title.trim()}”` : "That entry";

  if (input.isUpdate) {
    return `${quotedTitle} is updated. It stays in ${month} below and in Reports.`;
  }

  if (input.eventKind === "income") {
    return `${quotedTitle} is saved in ${month} below, and in Reports under Income.`;
  }

  return `${quotedTitle} is saved in ${month} below, and in this month’s spending on Reports.`;
}

export function ExpensesPageClient({
  initialData,
}: ExpensesPageClientProps) {
  const [transactions, setTransactions] = useState<ExpenseTransactionItem[]>(
    initialData.transactions,
  );
  const [oneTimeManualEntries, setOneTimeManualEntries] = useState<OneTimeManualEntryItem[]>(
    initialData.oneTimeManualEntries,
  );
  const [members, setMembers] = useState<WorkspaceMemberOption[]>(initialData.members);
  const [categories, setCategories] = useState<string[]>(initialData.categories);
  const [categoryCatalog, setCategoryCatalog] = useState(initialData.categoryCatalog);
  const [pagination, setPagination] = useState(initialData.pagination);
  const [filterOptions, setFilterOptions] = useState(initialData.filterOptions);
  const [scope, setScope] = useState(initialData.scope);
  const [page, setPage] = useState(initialData.query.page);
  const [selectedManualEntryId, setSelectedManualEntryId] = useState<string | null>(null);
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(
    initialData.query.transactionId ?? null,
  );
  const [manualEntryForm, setManualEntryForm] = useState<ManualEntryFormState>(() =>
    createInitialManualEntryFormState(initialData.query.month),
  );
  const [manualEntryAllocationForm, setManualEntryAllocationForm] =
    useState<AllocationFormState>(emptyAllocationForm);
  const [transactionAllocationForm, setTransactionAllocationForm] =
    useState<AllocationFormState>(emptyAllocationForm);
  const [searchQuery, setSearchQuery] = useState(initialData.query.searchQuery);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<ReviewStatusFilter>(
    initialData.query.reviewStatus,
  );
  const [monthFilter, setMonthFilter] = useState(initialData.query.month);
  const [accountFilter, setAccountFilter] = useState(initialData.query.accountId);
  const [isUrlStateReady, setIsUrlStateReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isManualEntryModalOpen, setIsManualEntryModalOpen] = useState(false);
  const [isAllocationModalOpen, setIsAllocationModalOpen] = useState(false);
  const [isClassificationModalOpen, setIsClassificationModalOpen] = useState(false);
  const [classificationForm, setClassificationForm] =
    useState<ClassificationFormState>(emptyClassificationForm);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<string | null>(null);
  const [isSavingManualEntry, startSavingManualEntry] = useTransition();
  const [isDeletingManualEntry, startDeletingManualEntry] = useTransition();
  const [isSavingManualAllocation, startSavingManualAllocation] = useTransition();
  const [isSavingTransactionAllocation, startSavingTransactionAllocation] = useTransition();
  const [justSavedManualEntryId, setJustSavedManualEntryId] = useState<string | null>(null);
  const [savedEntryMonth, setSavedEntryMonth] = useState<string | null>(null);
  const pendingManualEntryIdRef = useRef<string | null>(null);
  const monthFilterRef = useRef(monthFilter);
  const loadGenerationRef = useRef(0);
  const lastWrittenMonthRef = useRef<string | null>(null);
  const restoringFromPopRef = useRef(false);
  const accountsRef = useRef(initialData.filterOptions.accounts);
  const deferredSearchQuery = useDeferredValue(searchQuery);

  useEffect(() => {
    accountsRef.current = filterOptions.accounts;
    monthFilterRef.current = monthFilter;
  }, [filterOptions.accounts, monthFilter]);

  function applyExpensesData(
    data: ExpensesPageData,
    options?: LoadExpensesOptions,
  ) {
    const nextTransactions = data.transactions;
    const nextOneTimeManualEntries = data.oneTimeManualEntries;
    const nextMembers = data.members;
    const nextCategories = data.categories;
    const nextCategoryCatalog = data.categoryCatalog;

    setTransactions(nextTransactions);
    setOneTimeManualEntries(nextOneTimeManualEntries);
    setMembers(nextMembers);
    setCategories(nextCategories);
    setCategoryCatalog(nextCategoryCatalog);
    setPagination(data.pagination);
    setFilterOptions(data.filterOptions);
    setScope(data.scope);
    setPage(data.query.page);
    setAccountFilter(data.query.accountId);
    setSelectedManualEntryId((current) => {
      if (options?.manualEntryId !== undefined) {
        return options.manualEntryId &&
          nextOneTimeManualEntries.some((entry) => entry.id === options.manualEntryId)
          ? options.manualEntryId
          : null;
      }

      return current && nextOneTimeManualEntries.some((entry) => entry.id === current)
        ? current
        : null;
    });
    setSelectedTransactionId((current) => {
      if (options?.transactionId !== undefined) {
        return options.transactionId &&
          nextTransactions.some((transaction) => transaction.id === options.transactionId)
          ? options.transactionId
          : data.query.transactionId ?? null;
      }

      return current && nextTransactions.some((transaction) => transaction.id === current)
        ? current
        : data.query.transactionId ?? nextTransactions[0]?.id ?? null;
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
    setCategories(initialData.categories);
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

  const selectedManualEntry =
    oneTimeManualEntries.find((entry) => entry.id === selectedManualEntryId) ?? null;
  const deleteConfirmationEntry =
    oneTimeManualEntries.find((entry) => entry.id === deleteConfirmationId) ?? null;
  const selectedTransaction =
    transactions.find((transaction) => transaction.id === selectedTransactionId) ?? null;
  const reviewCount = scope.pendingCount;
  const showManualsTable = shouldShowHistoryManuals({ month: scope.month });
  const isEditingManualEntry = Boolean(selectedManualEntry);
  const canSaveManualEntry = manualEntryFormIsComplete(manualEntryForm);
  const manualEntryClassificationOptions = listClassificationOptions(manualEntryForm.eventKind);
  const hasDefinedCategories = categories.length > 0;
  const transactionAllocationEditable =
    selectedTransaction?.classification &&
    selectedTransaction.classification.classificationType !== "transfer" &&
    selectedTransaction.classification.classificationType !== "ignore";
  const manualEntryAllocationSourceDirty = Boolean(
    selectedManualEntry &&
      (Math.abs((Number(manualEntryForm.amount) || 0) - Number(selectedManualEntry.originalAmount)) >=
        0.000001 ||
        manualEntryForm.eventDate !== selectedManualEntry.eventDate),
  );
  const visibleTransactions = transactions;
  const availableAccounts = filterOptions.accounts;
  const filtersActive =
    searchQuery.trim().length > 0 ||
    reviewStatusFilter !== "all" ||
    !isHistoryAccountAll(accountFilter);
  const reportsHref = !historyMonthIsUnscoped(monthFilter)
    ? `/reports?month=${monthFilter}&mode=payment_date`
    : "/reports";
  const reviewHref = (() => {
    const params = new URLSearchParams();
    if (!historyMonthIsUnscoped(monthFilter)) params.set("month", monthFilter);
    if (!isHistoryAccountAll(accountFilter)) params.set("account", accountFilter);
    const query = params.toString();
    return query ? `/transactions/review?${query}` : "/transactions/review";
  })();
  const scopeLabel = !historyMonthIsUnscoped(scope.month)
    ? formatYearMonthLabel(scope.month)
    : "all months";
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

    const row = document.querySelector<HTMLElement>(
      `[data-manual-entry-id="${justSavedManualEntryId}"]`,
    );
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
      !visibleTransactions.some((transaction) => transaction.id === selectedTransactionId)
    ) {
      setSelectedTransactionId(null);
    }
  }, [selectedTransactionId, visibleTransactions]);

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
      category: ["transfer", "ignore"].includes(classificationType) ? "" : current.category,
      categoryId: ["transfer", "ignore"].includes(classificationType) ? "" : current.categoryId,
      ...memberAttributionForClassificationType(
        classificationType,
        current,
        selectedTransaction?.accountOwnerMemberId ?? "",
      ),
      splitForSettlement: classificationType === "shared" ? current.splitForSettlement : false,
    }));
  }

  function changeHistoryMonth(next: string) {
    setMonthFilter(next);
    setPage(1);
  }

  function clearHistoryFilters() {
    setSearchQuery("");
    setReviewStatusFilter("all");
    setAccountFilter(HISTORY_ACCOUNT_ALL);
    setPage(1);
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
      pendingManualEntryIdRef.current = savedId;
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
        setMonthFilter(entryMonth);
        setPage(1);
      } else {
        pendingManualEntryIdRef.current = null;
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
      setMessage("Classification saved.");
      return true;
    } catch {
      setError("Could not save this classification.");
      return false;
    }
  }

  return (
    <section className="stack history-results" aria-busy={isLoading}>
      <article className="card">
        <div className="summary-strip">
          <div>
            <strong>{scope.totalCount}</strong>
            <span>In {scopeLabel}</span>
          </div>
          <div>
            <strong>{pagination.filteredCount}</strong>
            <span>Matching rows</span>
          </div>
          <div>
            <strong>{showManualsTable ? oneTimeManualEntries.length : 0}</strong>
            <span>Cash and one-off entries</span>
          </div>
          <div>
            <strong>{reviewCount}</strong>
            <span>Still need review</span>
          </div>
        </div>
      </article>

      <HistoryMonthNav
        defaultMonth={scope.defaultMonth}
        month={monthFilter}
        months={filterOptions.months}
        onChange={changeHistoryMonth}
      />

      {reviewCount > 0 ? (
        <p className="status warning">
          {reviewCount} imported transaction{reviewCount === 1 ? "" : "s"} in {scopeLabel} still
          need review.{" "}
          <Link href={reviewHref}>
            Review {reviewCount} left
          </Link>
        </p>
      ) : scope.totalCount > 0 ? (
        <div className="home-focus-card">
          <span className="badge badge-neutral">This scope is reviewed</span>
          <h3>Imported rows in {scopeLabel} no longer need review.</h3>
          <p>Open reports for this month, or keep browsing History.</p>
          <div className="action-row">
            <Link className="button" href={reportsHref}>Open reports</Link>
          </div>
        </div>
      ) : null}
      {error && !isManualEntryModalOpen ? <p className="status error" aria-live="assertive">{error}</p> : null}
      {message ? (
        <p className="status success" aria-live="polite">
          {message}
          {savedEntryMonth ? (
            <>
              {" "}
              <Link href={`/reports?month=${savedEntryMonth}&mode=payment_date`}>
                Open {formatYearMonthLabel(savedEntryMonth)} report
              </Link>
            </>
          ) : null}
        </p>
      ) : null}

      <section className="stack">
        <Modal
          open={isManualEntryModalOpen}
          onClose={() => setIsManualEntryModalOpen(false)}
          title={isEditingManualEntry ? "Edit expense or income" : "Add expense or income"}
          description="This is not from a bank import. After you save, you’ll see it in this month and in Reports."
        >
        <article className="stack compact">
          {error ? <p className="status error" role="alert">{error}</p> : null}
          {isEditingManualEntry ? (
            <div className="action-row">
              <button
                className="button button-secondary"
                type="button"
                onClick={startNewManualEntry}
              >
                New entry
              </button>
            </div>
          ) : null}

          <form
            className="stack compact"
            onSubmit={(event) => {
              event.preventDefault();
              startSavingManualEntry(() => {
                void submitManualEntry();
              });
            }}
          >
            <label className="field">
              <span>Title</span>
              <input
                className="input"
                required
                value={manualEntryForm.title}
                onChange={(event) =>
                  setManualEntryForm((current) => ({ ...current, title: event.target.value }))
                }
                placeholder="Annual bonus"
              />
            </label>

            <div className="inline-form">
              <label className="field">
                <span>Kind</span>
                <select
                  className="input"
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
                </select>
              </label>

              <label className="field">
                <span>Classification</span>
                <select
                  className="input"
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
                </select>
              </label>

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

            <div className="inline-form">
              <label className="field">
                <span>Category</span>
                <CategorySelect
                  categories={categoryCatalog}
                  categoryId={manualEntryForm.categoryId}
                  categoryName={manualEntryForm.category}
                  onChange={(categoryId, category) =>
                    setManualEntryForm((current) => ({ ...current, category, categoryId }))
                  }
                  blankLabel="Uncategorized"
                />
              </label>

              <label className="field">
                <span>Amount</span>
                <input
                  className="input"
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
              </label>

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

            {!hasDefinedCategories ? (
              <p className="helper-text">
                Add categories in <Link href="/settings">settings</Link> to turn this into a
                shared pick-list.
              </p>
            ) : null}

            {!canSaveManualEntry ? (
              <p className="helper-text">{manualEntryRequirementMessage(manualEntryForm)}</p>
            ) : null}

            <div className="action-row">
              <button
                className="button"
                disabled={isSavingManualEntry || !canSaveManualEntry}
                type="submit"
              >
                {isSavingManualEntry
                  ? "Saving..."
                  : isEditingManualEntry
                    ? "Save"
                    : "Save and show in this month"}
              </button>
              {isEditingManualEntry ? (
                <button className="link-button" type="button" onClick={startNewManualEntry}>
                  Cancel edit
                </button>
              ) : null}
            </div>
          </form>

          {isEditingManualEntry ? <div className="card stack compact allocation-panel">
            <div>
              <h3>Adjusted-period allocation</h3>
              <p className="muted-text">
                Keep payment-date behavior or split this one-time entry across the months
                it really belongs to.
              </p>
            </div>

            {!selectedManualEntry ? (
              <p className="helper-text">
                Create a manual entry first, or select one from the saved list to adjust
                its allocation.
              </p>
            ) : !isReportableFxNormalizedSpend(selectedManualEntry) ? (
              <p className="helper-text">Allocation becomes available after conversion.</p>
            ) : manualEntryAllocationSourceDirty ? (
              <p className="status warning">
                Save amount or date changes before editing allocation so reporting totals
                stay aligned.
              </p>
            ) : (
              <AllocationEditor
                currency={selectedManualEntry.workspaceCurrency}
                form={manualEntryAllocationForm}
                isSaving={isSavingManualAllocation}
                onSave={() =>
                  startSavingManualAllocation(() =>
                    void submitAllocationUpdate({
                      sourceId: selectedManualEntry.id,
                      sourceType: "manual",
                      form: manualEntryAllocationForm,
                    }),
                  )
                }
                setForm={setManualEntryAllocationForm}
                sourceDate={selectedManualEntry.eventDate}
                totalAmount={selectedManualEntry.normalizedAmount}
              />
            )}
          </div> : null}
        </article>
        </Modal>

        <Modal
          open={Boolean(deleteConfirmationEntry)}
          onClose={() => setDeleteConfirmationId(null)}
          title="Delete this entry?"
          description={
            deleteConfirmationEntry
              ? `“${deleteConfirmationEntry.title}” will be permanently removed.`
              : undefined
          }
        >
          <div className="action-row modal-actions-end">
            <button
              className="button button-secondary"
              type="button"
              onClick={() => setDeleteConfirmationId(null)}
            >
              Cancel
            </button>
            <button
              className="button button-danger"
              type="button"
              disabled={isDeletingManualEntry || !deleteConfirmationEntry}
              onClick={() => {
                if (deleteConfirmationEntry) {
                  startDeletingManualEntry(() => {
                    void deleteManualEntry(deleteConfirmationEntry.id);
                  });
                }
              }}
            >
              {isDeletingManualEntry ? "Deleting..." : "Delete entry"}
            </button>
          </div>
        </Modal>

        <article className="card">
          <div className="home-card-header">
            <div>
              <h2>Cash and one-off entries</h2>
              <p className="muted-text">
                Not from a bank import. Expenses show in this month’s spending. Income shows
                in Reports under Income.
              </p>
            </div>
            <button className="button" type="button" onClick={startNewManualEntry}>
              Add expense or income
            </button>
          </div>

          {!showManualsTable ? (
            <p className="empty-state">
              Pick a month to see cash and one-off entries for that month, or add one now.
            </p>
          ) : null}

          {showManualsTable && oneTimeManualEntries.length === 0 ? (
            <p className="empty-state">
              Nothing added for {formatYearMonthLabel(scope.month)} yet. Cash, reimbursements,
              bonuses, and other items that never hit the bank go here — not in the imported
              table below.
            </p>
          ) : null}

          {showManualsTable && oneTimeManualEntries.length > 0 ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Title</th>
                    <th>Kind</th>
                    <th>Amount</th>
                    <th>Classification</th>
                    <th>Reporting</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {oneTimeManualEntries.map((entry) => (
                    <tr
                      className={`table-row-interactive ${
                        selectedManualEntryId === entry.id ? "table-row-active" : ""
                      } ${justSavedManualEntryId === entry.id ? "table-row-just-saved" : ""}`.trim()}
                      data-manual-entry-id={entry.id}
                      key={entry.id}
                      onClick={() => {
                        setSelectedManualEntryId(entry.id);
                        setIsManualEntryModalOpen(true);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedManualEntryId(entry.id);
                        }
                      }}
                      tabIndex={0}
                    >
                      <td>{entry.eventDate}</td>
                      <td>
                        <strong>{entry.title}</strong>
                        <div className="table-note">{entry.payerMemberName ?? "Unassigned"}</div>
                      </td>
                      <td>{entry.eventKind}</td>
                      <td>{formatExpenseAmount(entry)}</td>
                      <td>
                        <span className="badge badge-neutral">
                          {formatManualEntryClassificationSummary(entry)}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            entry.allocation?.reportingMode === "allocated_period"
                              ? "badge-warning"
                              : "badge-neutral"
                          }`}
                        >
                          {formatAllocationSummary(entry.allocation)}
                        </span>
                      </td>
                      <td>
                        <div className="action-row">
                          <button
                            className="link-button"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedManualEntryId(entry.id);
                              setIsManualEntryModalOpen(true);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            className="link-button"
                            disabled={isDeletingManualEntry && pendingDeleteId === entry.id}
                            type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                              setDeleteConfirmationId(entry.id);
                          }}
                          >
                            {isDeletingManualEntry && pendingDeleteId === entry.id
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </article>
      </section>

      <article className="card">
        <div className="ledger-action-header">
          <div>
            <h2>Imported from the bank</h2>
            <p className="muted-text">
              These rows come from statements. Cash and one-off entries stay in the list above,
              then both appear together in Reports.
            </p>
          </div>
        </div>

        <div className="stack compact">
          <div className="history-filter-row">
            <label className="field history-search-field">
              <span>Search</span>
              <input
                className="input"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Merchant, description, account, or file"
              />
            </label>
            <label className="field">
              <span>Account</span>
              <select
                className="input"
                value={accountFilter}
                onChange={(event) => setAccountFilter(event.target.value)}
              >
                <option value={HISTORY_ACCOUNT_ALL}>All accounts</option>
                {availableAccounts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Review status</span>
              <select
                className="input"
                value={reviewStatusFilter}
                onChange={(event) =>
                  setReviewStatusFilter(event.target.value as ReviewStatusFilter)
                }
              >
                <option value="all">All rows</option>
                <option value="needs_review">Needs review</option>
                <option value="reviewed">Reviewed</option>
                <option value="automatic">Automatically classified</option>
              </select>
            </label>
          </div>

          <div className="page-actions">
            <p className="helper-text">
              Showing {visibleTransactions.length} of {pagination.filteredCount} imported
              transaction{pagination.filteredCount === 1 ? "" : "s"} in {scopeLabel}.
            </p>
            {filtersActive ? (
              <button className="link-button" type="button" onClick={clearHistoryFilters}>
                Clear filters
              </button>
            ) : null}
          </div>
        </div>

        {transactions.length === 0 ? (
          <p className="empty-state">
            {!scope.hasImportedTransactions
              ? "No imported transactions yet. Save an import first and they will show up here."
              : scope.totalCount === 0
                ? historyMonthIsUnscoped(scope.month)
                  ? "No imported transactions in all months yet."
                  : `No imported transactions in ${formatYearMonthLabel(scope.month)} yet.`
                : "No imported rows match the current search or filters."}
          </p>
        ) : null}

        {visibleTransactions.length > 0 ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Merchant</th>
                  <th>Original</th>
                  <th>Settlement</th>
                  <th>Normalized</th>
                  <th>Account</th>
                  <th>Import</th>
                  <th>Classification</th>
                  <th>Reporting period</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibleTransactions.map((transaction) => {
                  const transactionCurrencyState =
                    getCurrencyNormalizationDisplayState(transaction);

                  return (
                    <tr
                      className={
                        selectedTransactionId === transaction.id ? "table-row-active" : undefined
                      }
                      key={transaction.id}
                    >
                      <td>{transaction.transactionDate}</td>
                      <td>
                        <strong>{getTransactionMerchant(transaction)}</strong>
                        {transaction.description.trim() !== getTransactionMerchant(transaction).trim() ? (
                          <div className="table-note">{transaction.description}</div>
                        ) : null}
                      </td>
                      <td>
                        {formatMoneyDisplay(
                          transaction.originalAmount,
                          transaction.originalCurrency,
                          transaction.direction,
                        )}
                      </td>
                      <td>
                        {formatMoneyDisplay(
                          transaction.settlementAmount,
                          transaction.settlementCurrency,
                          transaction.direction,
                        )}
                      </td>
                      <td>
                        <div className="stack compact">
                          <span>
                            {formatExpenseAmount(transaction)}
                          </span>
                          {transactionCurrencyState.label && isReportableFxNormalizedSpend(transaction) ? (
                            <span
                              className={`badge ${
                                transactionCurrencyState.tone === "warning"
                                  ? "badge-warning"
                                  : "badge-neutral"
                              }`}
                            >
                              {transactionCurrencyState.label}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <span
                          className="table-primary-text"
                          title={transaction.accountDisplayName}
                        >
                          {transaction.accountDisplayName}
                        </span>
                      </td>
                      <td>
                        <ImportSourceCell
                          sourceName={transaction.importSourceName}
                          filename={transaction.importOriginalFilename}
                        />
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            transaction.classification ? "badge-neutral" : "badge-warning"
                          }`}
                        >
                          {formatClassificationSummary(transaction.classification)}
                        </span>
                        {transaction.classification ? (
                          <div className="table-note">
                            {formatDecisionSourceLabel(transaction.classification.decidedBy)}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            transaction.allocation?.reportingMode === "allocated_period"
                              ? "badge-warning"
                              : "badge-neutral"
                          }`}
                        >
                          {formatAllocationSummary(transaction.allocation)}
                        </span>
                      </td>
                      <td>
                        <div className="action-row">
                          <button
                            className="link-button"
                            type="button"
                            onClick={() => openAllocationEditor(transaction.id)}
                          >
                            {selectedTransactionId === transaction.id
                              ? "Adjusting period"
                              : "Adjust period"}
                          </button>
                          <button
                            className="link-button"
                            type="button"
                            onClick={() => openClassificationEditor(transaction.id)}
                          >
                            {transaction.classification ? "Correct this transaction" : "Classify"}
                          </button>
                          {transaction.classification?.decidedBy === "rule" ? (
                            <Link className="link-button" href={`/transactions/review?transactionId=${encodeURIComponent(transaction.id)}`}>Inspect or stop rule</Link>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        {pagination.filteredCount > 0 ? (
          <nav className="review-pagination" aria-label="History pages">
            <button
              className="button button-secondary"
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((current) => Math.max(current - 1, 1))}
            >
              Previous page
            </button>
            <p aria-live="polite">
              Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong>
            </p>
            <button
              className="button button-secondary"
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((current) => Math.min(current + 1, pagination.totalPages))}
            >
              Next page
            </button>
          </nav>
        ) : null}

      </article>

      <Modal
        open={isClassificationModalOpen}
        onClose={() => setIsClassificationModalOpen(false)}
        size="wide"
        title={selectedTransaction?.classification ? "Edit classification" : "Classify transaction"}
        description="Update how this transaction should be treated in reports."
      >
        {selectedTransaction ? (
          <div className="stack compact">
            <div className="transaction-modal-summary">
              <strong>{getTransactionMerchant(selectedTransaction)}</strong>
              <span className="table-note">
                {selectedTransaction.transactionDate} · {formatExpenseAmount(selectedTransaction)}
              </span>
            </div>

            <ClassificationTypePicker
              value={classificationForm.classificationType}
              onChange={changeClassificationType}
            />

            {!(["transfer", "ignore"] as Array<ClassificationType | "">).includes(
              classificationForm.classificationType,
            ) ? (
              <label className="field">
                <span>Category</span>
                <CategorySelect
                  categories={categoryCatalog}
                  categoryId={classificationForm.categoryId}
                  categoryName={classificationForm.category}
                  onChange={(categoryId, category) =>
                    setClassificationForm((current) => ({ ...current, category, categoryId }))
                  }
                  blankLabel="Uncategorized"
                />
              </label>
            ) : null}

            {classificationForm.classificationType ? (
              <MemberAttributionFields
                classificationType={classificationForm.classificationType}
                value={classificationForm}
                members={members}
                accountOwnerMemberId={selectedTransaction.accountOwnerMemberId}
                lockPayerToAccount={Boolean(selectedTransaction.accountOwnerMemberId)}
                onChange={(next) =>
                  setClassificationForm((current) => ({ ...current, ...next }))
                }
              />
            ) : null}
            <SplitForSettlementField
              classificationType={classificationForm.classificationType}
              value={classificationForm.splitForSettlement}
              canSplit={members.length >= 2}
              onChange={(splitForSettlement) =>
                setClassificationForm((current) => ({ ...current, splitForSettlement }))
              }
            />

            <div className="action-row">
              <button
                className="button"
                type="button"
                onClick={() =>
                  void submitClassificationUpdate().then((saved) => {
                    if (saved) setIsClassificationModalOpen(false);
                  })
                }
              >
                Save classification
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={isAllocationModalOpen}
        onClose={() => setIsAllocationModalOpen(false)}
        size="wide"
        title="Adjust reporting period"
        description="Choose how this transaction should appear in monthly reports."
      >
        {selectedTransaction ? (
          <div className="stack compact">
            <div className="transaction-modal-summary">
              <strong>{getTransactionMerchant(selectedTransaction)}</strong>
              <span className="table-note">
                {selectedTransaction.transactionDate} · {formatExpenseAmount(selectedTransaction)}
              </span>
            </div>
            {!isReportableFxNormalizedSpend(selectedTransaction) ? (
              <p className="helper-text">Allocation becomes available after conversion.</p>
            ) : !transactionAllocationEditable ? (
              <p className="helper-text">
                Save a reportable classification in the review queue before editing this
                transaction&apos;s allocation.
              </p>
            ) : (
              <AllocationEditor
                currency={selectedTransaction.workspaceCurrency}
                direction={selectedTransaction.direction}
                form={transactionAllocationForm}
                isSaving={isSavingTransactionAllocation}
                onSave={() =>
                  startSavingTransactionAllocation(() =>
                    submitAllocationUpdate({
                      sourceId: selectedTransaction.id,
                      sourceType: "transaction",
                      form: transactionAllocationForm,
                    }).then((saved) => {
                      if (saved) setIsAllocationModalOpen(false);
                    }),
                  )
                }
                setForm={setTransactionAllocationForm}
                sourceDate={selectedTransaction.transactionDate}
                totalAmount={selectedTransaction.normalizedAmount}
              />
            )}
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
