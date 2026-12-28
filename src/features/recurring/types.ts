import type { ClassificationType } from "@/features/expenses/constants";
import type {
  EventKind,
  NormalizationMode,
  RecurrenceRule,
} from "@/features/recurring/constants";
import type { WorkspaceCategoryItem } from "@/features/workspaces/types";

export type RecurringEntryVersionItem = {
  id: string;
  effectiveStartMonth: string;
  effectiveEndMonth: string | null;
  amount: string;
  currency: string;
  normalizationMode: NormalizationMode;
  recurrenceRule: RecurrenceRule | string;
  notes: string | null;
};

export type RecurringEntryItem = {
  id: string;
  title: string;
  eventKind: EventKind;
  payerMemberId: string | null;
  payerMemberName: string | null;
  personalOwnerMemberId: string | null;
  personalOwnerName: string | null;
  receivedByMemberId: string | null;
  receivedByName: string | null;
  classificationType: ClassificationType;
  splitForSettlement: boolean;
  category: string | null;
  categoryId: string | null;
  active: boolean;
  amountVaries: boolean;
  versions: RecurringEntryVersionItem[];
  currentVersion: RecurringEntryVersionItem | null;
};

export type GeneratedManualEntryItem = {
  id: string;
  sourceId: string | null;
  title: string;
  eventKind: EventKind;
  originalAmount: string;
  originalCurrency: string;
  normalizedAmount: string;
  valuationState: import("@/db/schema").ValuationState;
  workspaceCurrency: string;
  payerMemberId: string | null;
  payerMemberName: string | null;
  personalOwnerMemberId: string | null;
  personalOwnerName: string | null;
  receivedByMemberId: string | null;
  receivedByName: string | null;
  classificationType: ClassificationType;
  splitForSettlement: boolean;
  category: string | null;
  categoryId: string | null;
  eventDate: string;
};

export type RecurringPageData = {
  fxPolicy?: import("@/db/schema").ValuationPolicy;
  workspaceCurrency: string;
  members: Array<{
    id: string;
    displayName: string;
  }>;
  categories: string[];
  categoryCatalog: WorkspaceCategoryItem[];
  recurringEntries: RecurringEntryItem[];
  generatedEntries: GeneratedManualEntryItem[];
};
