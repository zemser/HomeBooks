import { CLASSIFICATION_TYPES } from "@/features/expenses/constants";
import { formatMoneyDisplay } from "@/features/expenses/presentation";
import type { EventKind, NormalizationMode } from "@/features/recurring/constants";
import type {
  RecurringEntryItem,
  RecurringEntryVersionItem,
} from "@/features/recurring/types";
import {
  currentMonthString,
  monthLabel,
  nextMonthString,
} from "@/features/recurring/utils";

export type RuleFormState = {
  title: string;
  eventKind: EventKind;
  personalOwnerMemberId: string;
  payerMemberId: string;
  receivedByMemberId: string;
  classificationType: (typeof CLASSIFICATION_TYPES)[number];
  splitForSettlement: boolean;
  category: string;
  categoryId: string;
  active: boolean;
  startsMonth: string;
  amount: string;
  currency: string;
  normalizationMode: NormalizationMode;
};

export type CreateRuleState = {
  title: string;
  eventKind: EventKind;
  personalOwnerMemberId: string;
  payerMemberId: string;
  receivedByMemberId: string;
  classificationType: (typeof CLASSIFICATION_TYPES)[number];
  splitForSettlement: boolean;
  category: string;
  categoryId: string;
  active: boolean;
  effectiveStartMonth: string;
  amount: string;
  currency: string;
  normalizationMode: NormalizationMode;
};

export type VersionFormState = {
  effectiveStartMonth: string;
  amount: string;
  currency: string;
  normalizationMode: NormalizationMode;
};

export type RecurringConfirm =
  | {
      kind: "save-rule";
      title: string;
      description: string;
    }
  | {
      kind: "delete-rule";
    }
  | {
      kind: "update-version";
      versionId: string;
      title: string;
      description: string;
    }
  | {
      kind: "delete-version";
      versionId: string;
      title: string;
      description: string;
    };

export function toMonthInputValue(value: string) {
  return value.slice(0, 7);
}

export function todayMonthInputValue() {
  return toMonthInputValue(currentMonthString());
}

export function nextMonthInputValue() {
  return toMonthInputValue(nextMonthString());
}

export function versionsByStart(entry: RecurringEntryItem) {
  return [...entry.versions].sort((left, right) =>
    left.effectiveStartMonth.localeCompare(right.effectiveStartMonth),
  );
}

export function openingVersionOf(entry: RecurringEntryItem) {
  return versionsByStart(entry)[0] ?? null;
}

export function nextAmountVersionOf(entry: RecurringEntryItem) {
  return versionsByStart(entry)[1] ?? null;
}

export function canRemoveAmountChange(entry: RecurringEntryItem, version: RecurringEntryVersionItem) {
  return (
    versionsByStart(entry).length > 1 && version.effectiveStartMonth > currentMonthString()
  );
}

export function canEditHistoryAmount(entry: RecurringEntryItem, version: RecurringEntryVersionItem) {
  return entry.currentVersion?.id !== version.id;
}

export function versionReportsRangeLabel(version: RecurringEntryVersionItem) {
  const from = monthLabel(version.effectiveStartMonth);

  if (version.effectiveEndMonth) {
    const until = monthLabel(version.effectiveEndMonth);
    return from === until ? from : `${from}–${until}`;
  }

  if (version.effectiveStartMonth >= currentMonthString()) {
    return `${from} onward`;
  }

  return `${from}–now`;
}

export function moneyFieldsChanged(
  version: RecurringEntryVersionItem,
  next: { amount: string; currency: string; normalizationMode: NormalizationMode },
) {
  return (
    Number(version.amount) !== Number(next.amount) ||
    version.currency !== next.currency ||
    version.normalizationMode !== next.normalizationMode
  );
}

export function versionToFormState(
  version: RecurringEntryVersionItem,
  workspaceCurrency: string,
): VersionFormState {
  return {
    effectiveStartMonth: toMonthInputValue(version.effectiveStartMonth),
    amount: Number(version.amount).toFixed(2),
    currency: version.currency || workspaceCurrency,
    normalizationMode: version.normalizationMode,
  };
}

export function recurringCardAmountLine(entry: RecurringEntryItem) {
  const currentVersion = entry.currentVersion;

  if (!currentVersion) {
    return null;
  }

  const amount = formatMoneyDisplay(currentVersion.amount, currentVersion.currency);
  const openingVersion = openingVersionOf(entry);
  const openingMonth = openingVersion?.effectiveStartMonth ?? currentVersion.effectiveStartMonth;

  if (openingVersion && openingVersion.id !== currentVersion.id) {
    return `${amount} from ${monthLabel(currentVersion.effectiveStartMonth)} · started ${monthLabel(openingMonth)}`;
  }

  return `${amount} starting ${monthLabel(openingMonth)}`;
}

export const initialCreateState: CreateRuleState = {
  title: "",
  eventKind: "expense",
  personalOwnerMemberId: "",
  payerMemberId: "",
  receivedByMemberId: "",
  classificationType: "shared",
  splitForSettlement: false,
  category: "",
  categoryId: "",
  active: true,
  effectiveStartMonth: todayMonthInputValue(),
  amount: "",
  currency: "ILS",
  normalizationMode: "none",
};

export const initialVersionState: VersionFormState = {
  effectiveStartMonth: nextMonthInputValue(),
  amount: "",
  currency: "ILS",
  normalizationMode: "none",
};

export function isForeignCurrency(currency: string, workspaceCurrency: string | undefined) {
  return Boolean(workspaceCurrency) && currency !== workspaceCurrency;
}
