import { emptyMemberAttributionFormValue } from "@/components/expenses/member-attribution-fields";
import type { ClassificationType } from "@/features/expenses/constants";
import type { ReviewQueueSummary } from "@/features/expenses/types";

export type SingleFormState = {
  classificationType: ClassificationType | "";
  category: string;
  categoryId: string;
  personalOwnerMemberId: string;
  paidByMemberId: string;
  receivedByMemberId: string;
  splitForSettlement: boolean;
  createRule: boolean;
  applyToSimilar: boolean;
};

export type BulkFormState = {
  classificationType: ClassificationType | "";
  category: string;
  categoryId: string;
  personalOwnerMemberId: string;
  paidByMemberId: string;
  receivedByMemberId: string;
  splitForSettlement: boolean;
};

export type ActiveFilterKey =
  | "search"
  | "month"
  | "import"
  | "account"
  | "minimum"
  | "maximum"
  | "sort"
  | "view";

export type ReviewImportOption = {
  id: string;
  label: string;
};

export const emptySingleForm: SingleFormState = {
  classificationType: "",
  category: "",
  categoryId: "",
  ...emptyMemberAttributionFormValue(),
  splitForSettlement: false,
  createRule: false,
  applyToSimilar: false,
};

export const emptyBulkForm: BulkFormState = {
  classificationType: "",
  category: "",
  categoryId: "",
  ...emptyMemberAttributionFormValue(),
  splitForSettlement: false,
};

export const emptyReviewSummary: ReviewQueueSummary = {
  totalTransactionCount: 0,
  reviewedCount: 0,
  queueCount: 0,
  completionPercentage: 100,
  latestTransactionMonth: null,
  remainingByImport: [],
  statementLibrary: [],
  selectedImport: null,
  selectedMonth: null,
};
