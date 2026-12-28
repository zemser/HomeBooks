import { createMonthlyAverageNormalizer, createRateLookupFromMap, loadSeededMonthlyRates, previousMonthFromTransactionDate } from "@/features/currency/monthly-rates";
import { requestMissingFxRates } from "@/features/currency/rate-requests";
import { and, asc, eq, inArray, or } from "drizzle-orm";

import type { DbExecutor } from "@/db";
import {
  expenseEvents,
  manualEntries,
  manualEntryOverrides,
  sharedExpenseSplits,
  type ValuationPolicy,
  type ValuationState,
} from "@/db/schema";
import { normalizeAmountToWorkspaceCurrency } from "@/features/currency/normalize";
import { amountStringToMicros } from "@/features/expenses/allocation-core";
import type { ClassificationType } from "@/features/expenses/constants";
import type { EventKind, NormalizationMode } from "@/features/recurring/constants";
import type { RecurringEntryItem, RecurringEntryVersionItem } from "@/features/recurring/types";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export type DbTransaction = Parameters<Parameters<DbExecutor["transaction"]>[0]>[0];

export type ExistingGeneratedManualEntryRow = {
  id: string;
  sourceId: string | null;
  eventDate: string;
  eventKind: EventKind;
  title: string;
  originalCurrency: string;
  originalAmount: string;
  workspaceCurrency: string;
  normalizedAmount: string;
  valuationState: ValuationState;
  valuationPolicy: ValuationPolicy;
  exchangeRateId: string | null;
  referenceMonth: string | null;
  normalizationRate: string | null;
  normalizationRateSource: string | null;
  payerMemberId: string | null;
  personalOwnerMemberId: string | null;
  receivedByMemberId: string | null;
  classificationType: ClassificationType;
  splitForSettlement: boolean;
  category: string | null;
  categoryId: string | null;
};

export type RecurringGeneratedRowSeed = {
  sourceId: string;
  eventDate: string;
  eventKind: EventKind;
  title: string;
  originalCurrency: string;
  originalAmount: string;
  workspaceCurrency: string;
  normalizedAmount: string;
  valuationState: ValuationState;
  valuationPolicy: ValuationPolicy;
  exchangeRateId: string | null;
  referenceMonth: string | null;
  normalizationRate: string | null;
  normalizationRateSource: string | null;
  payerMemberId: string | null;
  personalOwnerMemberId: string | null;
  receivedByMemberId: string | null;
  classificationType: ClassificationType;
  splitForSettlement: boolean;
  category: string | null;
  categoryId: string | null;
};

export function payerMemberIdFromOverride(value: unknown) {
  if (!value || typeof value !== "object" || !("payerMemberId" in value)) {
    return undefined;
  }

  const payerMemberId = (value as { payerMemberId?: unknown }).payerMemberId;
  return typeof payerMemberId === "string" ? payerMemberId : payerMemberId === null ? null : undefined;
}

export function generatedManualEntryMatches(
  existing: ExistingGeneratedManualEntryRow,
  desired: RecurringGeneratedRowSeed,
) {
  return (
    existing.sourceId === desired.sourceId &&
    existing.eventDate === desired.eventDate &&
    existing.eventKind === desired.eventKind &&
    existing.title === desired.title &&
    existing.originalCurrency === desired.originalCurrency &&
    amountStringToMicros(existing.originalAmount) === amountStringToMicros(desired.originalAmount) &&
    existing.workspaceCurrency === desired.workspaceCurrency &&
    amountStringToMicros(existing.normalizedAmount) === amountStringToMicros(desired.normalizedAmount) &&
    existing.normalizationRate === desired.normalizationRate &&
    existing.normalizationRateSource === desired.normalizationRateSource &&
    existing.payerMemberId === desired.payerMemberId &&
    existing.personalOwnerMemberId === desired.personalOwnerMemberId &&
    existing.receivedByMemberId === desired.receivedByMemberId &&
    existing.classificationType === desired.classificationType &&
    existing.splitForSettlement === desired.splitForSettlement &&
    existing.category === desired.category &&
    existing.categoryId === desired.categoryId
  );
}

function normalizeGeneratedAmount(input: {
  amount: number;
  currency: string;
  workspaceCurrency: string;
  normalizationMode: NormalizationMode;
}) {
  const sameCurrency = input.currency === input.workspaceCurrency;
  return {
    ...normalizeAmountToWorkspaceCurrency({
      amount: input.amount,
      fromCurrency: input.currency,
      toCurrency: input.workspaceCurrency,
      monthlyAverageRate: 1,
      rateSource: sameCurrency ? "same-currency" : `${input.normalizationMode}-placeholder-rate-1`,
    }),
    valuationState: sameCurrency ? "recorded" as const : "legacy" as const,
    valuationPolicy: "legacy" as const,
    referenceMonth: null,
    exchangeRateId: null,
  };
}

export function recurringGeneratedKey(sourceId: string, eventDate: string) {
  return `${sourceId}:${eventDate}`;
}

export class RecurringSettlementConflictError extends Error {}

// Settlement writes take this same workspace materialization lock. Check the
// existing event before projection sync can replace its amount or delete it.
export async function assertRecurringSplitsEditable(
  context: CurrentWorkspaceContext,
  tx: DbTransaction,
  manualEntryIds: string[],
) {
  if (!manualEntryIds.length) return;

  const [protectedSplit] = await tx
    .select({ month: manualEntries.eventDate, status: sharedExpenseSplits.settlementStatus })
    .from(expenseEvents)
    .innerJoin(manualEntries, eq(manualEntries.id, expenseEvents.sourceId))
    .innerJoin(sharedExpenseSplits, eq(sharedExpenseSplits.expenseEventId, expenseEvents.id))
    .where(and(
      eq(expenseEvents.workspaceId, context.workspaceId),
      eq(expenseEvents.sourceType, "recurring"),
      inArray(expenseEvents.sourceId, manualEntryIds),
      or(eq(sharedExpenseSplits.settlementStatus, "settled"), eq(sharedExpenseSplits.splitMode, "fixed")),
    ))
    .orderBy(asc(manualEntries.eventDate))
    .limit(1);

  if (!protectedSplit) return;
  const month = protectedSplit.month.slice(0, 7);
  if (protectedSplit.status === "settled") {
    throw new RecurringSettlementConflictError(`This change affects a settled split for ${month}. Schedule the change for a later month or reopen the split in Settlements first.`);
  }
  throw new RecurringSettlementConflictError(`This change affects a fixed split for ${month}. Schedule the change for a later month or change the split to equal or percentage in Settlements first.`);
}

export async function deleteManualEntryRows(
  context: CurrentWorkspaceContext,
  tx: DbTransaction,
  manualEntryIds: string[],
) {
  if (manualEntryIds.length === 0) {
    return;
  }

  await assertRecurringSplitsEditable(context, tx, manualEntryIds);
  const overrideRows = await tx
    .select({
      id: manualEntryOverrides.id,
    })
    .from(manualEntryOverrides)
    .where(inArray(manualEntryOverrides.manualEntryId, manualEntryIds));

  if (overrideRows.length > 0) {
    await tx
      .delete(manualEntryOverrides)
      .where(
        inArray(
          manualEntryOverrides.id,
          overrideRows.map((row) => row.id),
        ),
      );
  }

  await tx.delete(manualEntries).where(inArray(manualEntries.id, manualEntryIds));
}

export function findCoveringVersion<T extends Pick<RecurringEntryVersionItem, "effectiveStartMonth" | "effectiveEndMonth">>(
  versions: T[],
  month: string,
) {
  return versions.find(
    (candidate) =>
      candidate.effectiveStartMonth <= month &&
      (!candidate.effectiveEndMonth || candidate.effectiveEndMonth >= month),
  );
}

export type GeneratedAmountValuer = Awaited<ReturnType<typeof createGeneratedAmountValuer>>;

export async function createGeneratedAmountValuer(
  context: CurrentWorkspaceContext,
  tx: DbTransaction,
  months: string[],
) {
  const policy = context.fxPolicy ?? "legacy";
  const rates = policy === "previous-month-v1"
    ? await loadSeededMonthlyRates(tx, months.map(previousMonthFromTransactionDate))
    : new Map();
  const value = createMonthlyAverageNormalizer(context.baseCurrency, createRateLookupFromMap(rates), policy);

  return (input: { amount: number; version: Pick<RecurringEntryVersionItem, "currency" | "normalizationMode">; month: string }) =>
    policy === "previous-month-v1"
      ? value({ amount: input.amount, fromCurrency: input.version.currency, transactionDate: input.month })
      : normalizeGeneratedAmount({
          amount: input.amount,
          currency: input.version.currency,
          workspaceCurrency: context.baseCurrency,
          normalizationMode: input.version.normalizationMode,
        });
}

export function buildGeneratedRowSeed(
  context: CurrentWorkspaceContext,
  input: {
    entry: RecurringEntryItem;
    version: RecurringEntryVersionItem;
    month: string;
    amount: number;
    valueAmount: GeneratedAmountValuer;
  },
): RecurringGeneratedRowSeed {
  const { entry, version, month, amount } = input;
  const normalized = input.valueAmount({ amount, version, month });

  return {
    sourceId: entry.id,
    eventDate: month,
    eventKind: entry.eventKind,
    title: entry.title,
    originalCurrency: version.currency,
    originalAmount: amount.toFixed(6),
    valuationState: normalized.valuationState,
    valuationPolicy: normalized.valuationPolicy,
    exchangeRateId: normalized.exchangeRateId,
    referenceMonth: normalized.referenceMonth,
    workspaceCurrency: context.baseCurrency,
    normalizedAmount: normalized.normalizedAmount.toFixed(6),
    normalizationRate: normalized.normalizationRate.toFixed(8),
    normalizationRateSource: normalized.normalizationRateSource,
    payerMemberId: entry.payerMemberId,
    personalOwnerMemberId: entry.personalOwnerMemberId,
    receivedByMemberId: entry.receivedByMemberId,
    classificationType: entry.classificationType,
    splitForSettlement: entry.splitForSettlement,
    category: entry.category,
    categoryId: entry.categoryId,
  };
}

export async function insertGeneratedRow(
  context: CurrentWorkspaceContext,
  tx: DbTransaction,
  row: RecurringGeneratedRowSeed,
) {
  const [createdRow] = await tx
    .insert(manualEntries)
    .values({
      workspaceId: context.workspaceId,
      sourceType: "recurring_generated",
      sourceId: row.sourceId,
      eventKind: row.eventKind,
      title: row.title,
      originalCurrency: row.originalCurrency,
      originalAmount: row.originalAmount,
      workspaceCurrency: row.workspaceCurrency,
      normalizedAmount: row.normalizedAmount,
      normalizationRate: row.normalizationRate,
      valuationState: row.valuationState,
      valuationPolicy: row.valuationPolicy,
      referenceMonth: row.referenceMonth,
      exchangeRateId: row.exchangeRateId,
      normalizationRateSource: row.normalizationRateSource,
      payerMemberId: row.payerMemberId,
      personalOwnerMemberId: row.personalOwnerMemberId,
      receivedByMemberId: row.receivedByMemberId,
      classificationType: row.classificationType,
      splitForSettlement: row.splitForSettlement,
      category: row.category,
      categoryId: row.categoryId,
      eventDate: row.eventDate,
    })
    .returning({
      id: manualEntries.id,
    });

  return createdRow.id;
}

export async function requestPendingGeneratedRates(
  context: CurrentWorkspaceContext,
  tx: DbTransaction,
  rows: RecurringGeneratedRowSeed[],
) {
  if (context.fxPolicy !== "previous-month-v1") {
    return;
  }

  await requestMissingFxRates(tx, rows.flatMap(row =>
    row.valuationState === "pending" && row.referenceMonth
      ? [{baseCurrency: row.originalCurrency, quoteCurrency: row.workspaceCurrency, yearMonth: row.referenceMonth}]
      : []
  ));
}
