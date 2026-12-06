import type { ExpensesPageData } from "@/features/expenses/types";

export type ExpensesResponse = Partial<ExpensesPageData> & {
  error?: string;
};

export type ManualEntryMutationResponse = {
  manualEntryId?: string;
  error?: string;
};

export type AllocationMutationResponse = {
  sourceId?: string;
  sourceType?: "transaction" | "manual";
  error?: string;
};

export type ClassificationMutationResponse = {
  error?: string;
  undoBatchId?: string;
};

export type LoadExpensesOptions = {
  manualEntryId?: string | null;
  transactionId?: string | null;
};

export type ReviewStatusFilter = "all" | "needs_review" | "reviewed" | "automatic";
