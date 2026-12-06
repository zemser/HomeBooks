export type PreviewTransaction = {
  transactionDate: string;
  bookingDate?: string;
  merchantRaw: string;
  category?: string;
  originalAmount: number;
  originalCurrency: string | null;
  settlementAmount?: number;
  settlementCurrency?: string;
  normalizedAmount: number;
  valuationState?: string;
  referenceMonth?: string | null;
  workspaceCurrency: string;
  statementSection?: string;
  normalizationRateSource: string;
  direction: "debit" | "credit";
};

export type AmbiguousPreviewRow = {
  key: string;
  sheet: string;
  row: number;
  merchant: string;
  date: string;
  amount: number;
  currency: string | null;
  existingMatchCount: number;
  autoWithOwner: boolean;
  autoWithoutOwner: boolean;
};

export type PreviewResponse = {
  accountOwnerMemberId: string | null;
  members: Array<{ id: string; displayName: string }>;
  automaticRuleCountWithOwner: number;
  automaticRuleCountWithoutOwner: number;
  detectedTemplate: {
    id: string;
    confidence: number;
    reason: string;
  };
  accountLabel?: string;
  statementLabel?: string;
  transactionCount: number;
  newTransactionCount: number;
  duplicateTransactionCount: number;
  automaticRuleCount: number;
  previewTransactions: PreviewTransaction[];
  warnings: string[];
  ambiguousRows?: AmbiguousPreviewRow[];
  pendingFxCount?: number;
  existingImport?: {
    id: string;
    originalFilename: string;
    createdAt: string;
  } | null;
};

export type SavedImportSummary = {
  id: string;
  originalFilename: string;
  importStatus: string;
  createdAt: string;
  completedAt: string | null;
  sourceName?: string | null;
  templateName?: string | null;
  transactionCount: number;
  reviewedTransactionCount: number;
  manuallyReviewedCount: number;
  ruleAppliedCount: number;
  reviewPendingCount: number;
  earliestTransactionDate: string | null;
  latestTransactionDate: string | null;
  accountId?: string | null;
  accountLabel?: string | null;
  accountOwnerMemberId?: string | null;
  accountOwnerName?: string | null;
};

export type SaveState = "idle" | "saving" | "saved" | "duplicate" | "error";

export type SaveOutcome = {
  transactionCount: number;
  duplicateTransactionCount: number;
  automaticRuleCount: number;
  updatedCount: number;
  newlyValuedCount: number;
};

export type RowDecision = "keep" | "skip";
