import {
  emptyMemberAttributionFormValue,
} from "@/components/expenses/member-attribution-fields";
import type { AllocationFormState } from "@/components/expenses/allocation-editor";
import { type ClassificationType } from "@/features/expenses/constants";
import {
  classificationsForEventKind,
  normalizeClassificationForEventKind,
} from "@/features/expenses/payer";
import { historyMonthIsUnscoped } from "@/features/expenses/history-query";
import {
  type OneTimeManualEntryClassificationType,
  type OneTimeManualEntryEventKind,
} from "@/features/manual-entries/constants";
import type { OneTimeManualEntryItem } from "@/features/manual-entries/types";
import { formatYearMonthLabel } from "@/lib/dates/months";

export type ClassificationFormState = {
  classificationType: ClassificationType | "";
  category: string;
  categoryId: string;
  personalOwnerMemberId: string;
  paidByMemberId: string;
  receivedByMemberId: string;
  splitForSettlement: boolean;
};

export type ManualEntryFormState = {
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

const EXPENSE_CLASSIFICATION_OPTIONS: OneTimeManualEntryClassificationType[] = [
  "shared",
  "personal",
];
const INCOME_CLASSIFICATION_OPTIONS: OneTimeManualEntryClassificationType[] = ["income"];

export const emptyClassificationForm: ClassificationFormState = {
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

export function createInitialManualEntryFormState(month: string): ManualEntryFormState {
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

export function manualEntryFormIsComplete(form: ManualEntryFormState) {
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

export function manualEntryRequirementMessage(form: ManualEntryFormState) {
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

export function manualEntryToFormState(entry: OneTimeManualEntryItem): ManualEntryFormState {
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

export function listClassificationOptions(
  eventKind: OneTimeManualEntryEventKind,
): OneTimeManualEntryClassificationType[] {
  return classificationsForEventKind(eventKind, [
    ...EXPENSE_CLASSIFICATION_OPTIONS,
    ...INCOME_CLASSIFICATION_OPTIONS,
  ]);
}

export function allocationSuccessMessage(form: AllocationFormState) {
  return form.reportingMode === "allocated_period"
    ? "Adjusted-period allocation saved."
    : "Allocation reset to payment month.";
}

export function manualEntrySavedMessage(input: {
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
