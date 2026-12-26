import {
  useCallback,
  useDeferredValue,
  useRef,
  useState,
  useTransition,
} from "react";

import {
  emptyAllocationForm,
  type AllocationFormState,
} from "@/components/expenses/allocation-editor";
import type { ReviewSort, ReviewView } from "@/features/expenses/review-filtering";
import type { ReviewQuery } from "@/features/expenses/review-query";
import type {
  ExpenseTransactionItem,
  ReviewQueueResponse,
  ReviewQueueSummary,
  WorkspaceMemberOption,
} from "@/features/expenses/types";

import {
  emptyBulkForm,
  emptySingleForm,
  type BulkFormState,
  type SingleFormState,
} from "./review-types";

export function useReviewWorkspaceState({
  initialData,
  initialQuery,
  initialTransactionId,
}: {
  initialData: ReviewQueueResponse;
  initialQuery: ReviewQuery;
  initialTransactionId: string | null;
}) {
  const [queue, setQueue] = useState<ExpenseTransactionItem[]>(initialData.queue);
  const [focusTransaction, setFocusTransaction] = useState<ExpenseTransactionItem | null>(
    initialData.focusTransaction,
  );
  const [members, setMembers] = useState<WorkspaceMemberOption[]>(initialData.members);
  const [categories, setCategories] = useState<string[]>(initialData.categories);
  const [categoryCatalog, setCategoryCatalog] = useState(initialData.categoryCatalog);
  const [recentCategories, setRecentCategories] = useState<string[]>(initialData.recentCategories);
  const [summary, setSummary] = useState<ReviewQueueSummary>(initialData.summary);
  const [pagination, setPagination] = useState(initialData.pagination);
  const [filterOptions, setFilterOptions] = useState(initialData.filterOptions);
  const [page, setPage] = useState(initialData.pagination.page);
  const [selectedTransactionId, setSelectedTransactionId] = useState<string | null>(
    initialTransactionId ?? initialData.focusTransaction?.id ?? initialData.queue[0]?.id ?? null,
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [singleForm, setSingleForm] = useState<SingleFormState>(emptySingleForm);
  const [bulkForm, setBulkForm] = useState<BulkFormState>(emptyBulkForm);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [allocationForm, setAllocationForm] = useState<AllocationFormState>(emptyAllocationForm);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [lastUndo, setLastUndo] = useState<{ batchId: string; label: string } | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialQuery.searchQuery);
  const [monthFilter, setMonthFilter] = useState(initialQuery.month);
  const [importFilter, setImportFilter] = useState(initialQuery.importId);
  const [accountFilter, setAccountFilter] = useState(initialQuery.accountId);
  const [minimumAmount, setMinimumAmount] = useState(initialQuery.minimumAmount);
  const [maximumAmount, setMaximumAmount] = useState(initialQuery.maximumAmount);
  const [sort, setSort] = useState<ReviewSort>(initialQuery.sort);
  const [view, setView] = useState<ReviewView>(initialQuery.view);
  const [isUrlStateReady, setIsUrlStateReady] = useState(false);
  const [isShortcutHelpOpen, setIsShortcutHelpOpen] = useState(false);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const reviewWorkspaceRef = useRef<HTMLElement>(null);
  const memberSelectRef = useRef<HTMLSelectElement>(null);
  const previousServerQueryRef = useRef<string | null>(null);
  const previousServerFilterRef = useRef<string | null>(null);
  const [isSavingSingle, startSavingSingle] = useTransition();
  const [isSavingBulk, startSavingBulk] = useTransition();
  const [isSavingAllocation, startSavingAllocation] = useTransition();
  const [isSubmittingSingle, setIsSubmittingSingle] = useState(false);
  const [isSubmittingBulk, setIsSubmittingBulk] = useState(false);
  const [bulkFormGeneration, setBulkFormGeneration] = useState(0);
  const selectedIdsRef = useRef(selectedIds);
  const preserveBulkFormOnCloseRef = useRef(false);
  const setMarkedIds = useCallback((next: string[]) => {
    selectedIdsRef.current = next;
    setSelectedIds(next);
  }, []);

  return {
    queue,
    setQueue,
    focusTransaction,
    setFocusTransaction,
    members,
    setMembers,
    categories,
    setCategories,
    categoryCatalog,
    setCategoryCatalog,
    recentCategories,
    setRecentCategories,
    summary,
    setSummary,
    pagination,
    setPagination,
    filterOptions,
    setFilterOptions,
    page,
    setPage,
    selectedTransactionId,
    setSelectedTransactionId,
    selectedIds,
    singleForm,
    setSingleForm,
    bulkForm,
    setBulkForm,
    isBulkModalOpen,
    setIsBulkModalOpen,
    allocationForm,
    setAllocationForm,
    isLoading,
    setIsLoading,
    error,
    setError,
    message,
    setMessage,
    lastUndo,
    setLastUndo,
    isUndoing,
    setIsUndoing,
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
    isShortcutHelpOpen,
    setIsShortcutHelpOpen,
    isSavingSingle,
    startSavingSingle,
    isSavingBulk,
    startSavingBulk,
    isSavingAllocation,
    startSavingAllocation,
    isSubmittingSingle,
    setIsSubmittingSingle,
    isSubmittingBulk,
    setIsSubmittingBulk,
    bulkFormGeneration,
    setBulkFormGeneration,
    deferredSearchQuery,
    reviewWorkspaceRef,
    memberSelectRef,
    previousServerQueryRef,
    previousServerFilterRef,
    selectedIdsRef,
    preserveBulkFormOnCloseRef,
    setMarkedIds,
  };
}

export type ReviewWorkspaceState = ReturnType<typeof useReviewWorkspaceState>;
