import Big from "big.js";

import { memberAttributionForClassificationType } from "@/components/expenses/member-attribution-fields";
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
import { formatMonthInputValue } from "@/features/reporting/presentation";

export type RuleIdentityFormState = {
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
  amountVaries: boolean;
  amount: string;
  currency: string;
  normalizationMode: NormalizationMode;
};

export type RuleFormState = RuleIdentityFormState & {
  startsMonth: string;
};

export type CreateRuleState = RuleIdentityFormState & {
  effectiveStartMonth: string;
};

export type MoneyFormState = Pick<
  RuleIdentityFormState,
  "amount" | "currency" | "normalizationMode"
>;

export type VersionFormState = MoneyFormState & {
  effectiveStartMonth: string;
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
      title: string;
      description: string;
    }
  | {
      kind: "delete-version";
      versionId: string;
      title: string;
      description: string;
    };

export function todayMonthInputValue() {
  return formatMonthInputValue(currentMonthString());
}

export function nextMonthInputValue() {
  return formatMonthInputValue(nextMonthString());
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

function sameAmount(stored: string, typed: string) {
  try {
    return new Big(stored).eq(new Big(typed));
  } catch {
    return stored.trim() === typed.trim();
  }
}

export function toAmountInputValue(amount: string) {
  return new Big(amount).toFixed(2);
}

export function moneyFieldsChanged(version: RecurringEntryVersionItem, next: MoneyFormState) {
  return (
    !sameAmount(version.amount, next.amount) ||
    version.currency !== next.currency ||
    version.normalizationMode !== next.normalizationMode
  );
}

export function versionToFormState(
  version: RecurringEntryVersionItem,
  workspaceCurrency: string,
): VersionFormState {
  return {
    effectiveStartMonth: formatMonthInputValue(version.effectiveStartMonth),
    amount: toAmountInputValue(version.amount),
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
  amountVaries: false,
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

export function withEventKind<T extends RuleIdentityFormState>(current: T, eventKind: EventKind): T {
  const isIncome = eventKind === "income";
  return {
    ...current,
    eventKind,
    classificationType: isIncome
      ? "income"
      : current.classificationType === "income"
        ? "shared"
        : current.classificationType,
    personalOwnerMemberId: isIncome ? "" : current.personalOwnerMemberId,
    payerMemberId: isIncome ? "" : current.payerMemberId,
    receivedByMemberId: isIncome ? current.receivedByMemberId : "",
    splitForSettlement: isIncome ? false : current.splitForSettlement,
  };
}

export function withClassificationType<T extends RuleIdentityFormState>(
  current: T,
  classificationType: RuleIdentityFormState["classificationType"],
): T {
  const nextAttribution = memberAttributionForClassificationType(classificationType, {
    personalOwnerMemberId: current.personalOwnerMemberId,
    paidByMemberId: current.payerMemberId,
    receivedByMemberId: current.receivedByMemberId,
  });
  return {
    ...current,
    classificationType,
    personalOwnerMemberId: nextAttribution.personalOwnerMemberId,
    payerMemberId: nextAttribution.paidByMemberId,
    receivedByMemberId: nextAttribution.receivedByMemberId,
    splitForSettlement: classificationType === "shared" ? current.splitForSettlement : false,
  };
}

export function withCurrency<T extends MoneyFormState>(
  current: T,
  currency: string,
  workspaceCurrency: string | undefined,
): T {
  return {
    ...current,
    currency,
    normalizationMode: currency === workspaceCurrency ? "none" : current.normalizationMode,
  };
}
