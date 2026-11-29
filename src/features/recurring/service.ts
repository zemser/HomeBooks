import { createMonthlyAverageNormalizer, createRateLookupFromMap, loadSeededMonthlyRates, previousMonthFromTransactionDate } from "@/features/currency/monthly-rates";
import { requestMissingFxRates } from "@/features/currency/rate-requests";
import type { ValuationPolicy, ValuationState } from "@/db/schema";
import { and, asc, desc, eq, gte, inArray, lte, or } from "drizzle-orm";

import { getDb, type DbExecutor } from "@/db";
import {
  expenseEvents,
  manualEntries,
  manualEntryOverrides,
  manualRecurringExpenses,
  recurringEntryVersions,
  sharedExpenseSplits,
} from "@/db/schema";
import { normalizeAmountToWorkspaceCurrency } from "@/features/currency/normalize";
import { amountStringToMicros } from "@/features/expenses/allocation-core";
import type { ClassificationType } from "@/features/expenses/constants";
import {
  classificationAllowsPayer,
  getEventKindClassificationValidationMessage,
  getMemberAttributionValidationMessage,
  getSplitForSettlementValidationMessage,
  normalizeMemberAttribution,
  normalizeSplitForSettlement,
} from "@/features/expenses/payer";
import { listWorkspaceMembers } from "@/features/expenses/queries";
import { syncManualEntryExpenseEvents } from "@/features/reporting/expense-events";
import {
  listWorkspaceCategories,
  normalizeOptionalWorkspaceCategoryName,
  resolveWorkspaceCategory,
} from "@/features/workspaces/categories";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import type {
  EventKind,
  NormalizationMode,
  RecurrenceRule,
} from "@/features/recurring/constants";
import { getEffectiveNormalizationMode } from "@/features/recurring/normalization";
import { acquireRecurringMaterializationLock } from "@/features/recurring/materialization-lock";
import type {
  GeneratedManualEntryItem,
  RecurringEntryItem,
  RecurringEntryVersionItem,
} from "@/features/recurring/types";
import {
  currentMonthString,
  earlierMonthString,
  listMonthStringsBetween,
  normalizeMonthString,
  previousMonthString,
} from "@/features/recurring/utils";

type CreateRecurringEntryInput = {
  title: string;
  eventKind: EventKind;
  personalOwnerMemberId?: string | null;
  payerMemberId?: string | null;
  receivedByMemberId?: string | null;
  classificationType: ClassificationType;
  splitForSettlement?: boolean | null;
  category?: string | null;
  categoryId?: string | null;
  effectiveStartMonth: string;
  amount: number;
  currency: string;
  normalizationMode: NormalizationMode;
  recurrenceRule: RecurrenceRule;
  notes?: string | null;
};

type UpdateRecurringEntryInput = {
  title: string;
  eventKind: EventKind;
  personalOwnerMemberId?: string | null;
  payerMemberId?: string | null;
  receivedByMemberId?: string | null;
  classificationType: ClassificationType;
  splitForSettlement?: boolean | null;
  category?: string | null;
  categoryId?: string | null;
  active: boolean;
  effectiveStartMonth?: string;
  versionUpdate?: Omit<UpdateRecurringVersionInput, "recurringEntryId">;
};

type CreateRecurringVersionInput = {
  recurringEntryId: string;
  effectiveStartMonth: string;
  amount: number;
  currency: string;
  normalizationMode: NormalizationMode;
  recurrenceRule: RecurrenceRule;
  notes?: string | null;
};

type UpdateRecurringVersionInput = {
  recurringEntryId: string;
  versionId: string;
  amount: number;
  currency: string;
  normalizationMode: NormalizationMode;
  notes?: string | null;
};

type GenerateEntriesInput = {
  startMonth: string;
  endMonth: string;
};

type DbTransaction = Parameters<Parameters<DbExecutor["transaction"]>[0]>[0];

type MaterializeRecurringEntriesInput = GenerateEntriesInput & {
  recurringEntryIds?: string[];
  allowFutureMonths?: boolean;
};

type ExistingGeneratedManualEntryRow = {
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

type RecurringGeneratedRowSeed = {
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

function payerMemberIdFromOverride(value: unknown) {
  if (!value || typeof value !== "object" || !("payerMemberId" in value)) {
    return undefined;
  }

  const payerMemberId = (value as { payerMemberId?: unknown }).payerMemberId;
  return typeof payerMemberId === "string" ? payerMemberId : payerMemberId === null ? null : undefined;
}

function normalizeOptionalText(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function generatedManualEntryMatches(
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

async function assertWorkspaceRecurringEntry(
  context: CurrentWorkspaceContext,
  recurringEntryId: string,
  db: DbExecutor,
) {
  const recurringEntry = await db.query.manualRecurringExpenses.findFirst({
    where: and(
      eq(manualRecurringExpenses.id, recurringEntryId),
      eq(manualRecurringExpenses.workspaceId, context.workspaceId),
    ),
  });

  if (!recurringEntry) {
    throw new Error("Recurring entry was not found in the current workspace.");
  }

  return recurringEntry;
}

async function listRecurringVersions(recurringEntryId: string, db: DbExecutor) {
  return db
    .select({
      id: recurringEntryVersions.id,
      effectiveStartMonth: recurringEntryVersions.effectiveStartMonth,
      effectiveEndMonth: recurringEntryVersions.effectiveEndMonth,
      amount: recurringEntryVersions.amount,
      currency: recurringEntryVersions.currency,
      normalizationMode: recurringEntryVersions.normalizationMode,
      recurrenceRule: recurringEntryVersions.recurrenceRule,
      notes: recurringEntryVersions.notes,
    })
    .from(recurringEntryVersions)
    .where(eq(recurringEntryVersions.recurringEntryId, recurringEntryId))
    .orderBy(asc(recurringEntryVersions.effectiveStartMonth));
}

async function assertWorkspaceMember(
  context: CurrentWorkspaceContext,
  memberId: string | null,
  db: DbExecutor,
) {
  if (!memberId) {
    return;
  }

  const members = await listWorkspaceMembers(context, db);
  const exists = members.some((member) => member.id === memberId);

  if (!exists) {
    throw new Error("Selected member does not belong to the current workspace.");
  }
}

function validateRecurringClassification(input: {
  eventKind: EventKind;
  classificationType: ClassificationType;
  personalOwnerMemberId: string | null;
  payerMemberId: string | null;
  receivedByMemberId: string | null;
  splitForSettlement?: boolean | null;
  activeMemberCount: number;
}) {
  const eventKindValidationMessage = getEventKindClassificationValidationMessage(input);

  if (eventKindValidationMessage) {
    throw new Error(eventKindValidationMessage);
  }

  const memberValidationMessage = getMemberAttributionValidationMessage({
    classificationType: input.classificationType,
    personalOwnerMemberId: input.personalOwnerMemberId,
    paidByMemberId: input.payerMemberId,
    receivedByMemberId: input.receivedByMemberId,
  });

  if (memberValidationMessage) {
    throw new Error(memberValidationMessage);
  }

  const splitValidationMessage = getSplitForSettlementValidationMessage({
    classificationType: input.classificationType,
    splitForSettlement: input.splitForSettlement,
    activeMemberCount: input.activeMemberCount,
    writeMode: "interactive",
  });

  if (splitValidationMessage) {
    throw new Error(splitValidationMessage);
  }
}

function normalizeCurrencyCode(value: string) {
  const normalized = value.trim().toUpperCase();

  if (!/^[A-Z]{3}$/.test(normalized)) {
    throw new Error("Currency must be a 3-letter code.");
  }

  return normalized;
}

function assertMonthRange(startMonth: string, endMonth: string) {
  if (startMonth > endMonth) {
    throw new Error("Start month must be before or equal to end month.");
  }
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

function mapVersion(row: {
  id: string;
  effectiveStartMonth: string;
  effectiveEndMonth: string | null;
  amount: string;
  currency: string;
  normalizationMode: NormalizationMode;
  recurrenceRule: string;
  notes: string | null;
}): RecurringEntryVersionItem {
  return {
    id: row.id,
    effectiveStartMonth: row.effectiveStartMonth,
    effectiveEndMonth: row.effectiveEndMonth,
    amount: row.amount,
    currency: row.currency,
    normalizationMode: row.normalizationMode,
    recurrenceRule: row.recurrenceRule,
    notes: row.notes,
  };
}

function recurringGeneratedKey(sourceId: string, eventDate: string) {
  return `${sourceId}:${eventDate}`;
}

function clampMaterializationRangeToCurrentMonth(
  input: MaterializeRecurringEntriesInput,
): { startMonth: string; endMonth: string } | null {
  const startMonth = normalizeMonthString(input.startMonth);
  const endMonth = normalizeMonthString(input.endMonth);

  if (input.allowFutureMonths) {
    assertMonthRange(startMonth, endMonth);

    return {
      startMonth,
      endMonth,
    };
  }

  const currentMonth = currentMonthString();

  if (startMonth > currentMonth) {
    return null;
  }

  const clampedEndMonth = endMonth > currentMonth ? currentMonth : endMonth;
  assertMonthRange(startMonth, clampedEndMonth);

  return {
    startMonth,
    endMonth: clampedEndMonth,
  };
}

async function withRecurringMaterializationLock<T>(
  context: CurrentWorkspaceContext,
  db: DbExecutor,
  run: (tx: DbTransaction) => Promise<T>,
) {
  return db.transaction(async (tx) => {
    await acquireRecurringMaterializationLock(context, tx);

    return run(tx);
  });
}

export class RecurringSettlementConflictError extends Error {}

// Settlement writes take this same workspace materialization lock. Check the
// existing event before projection sync can replace its amount or delete it.
async function assertRecurringSplitsEditable(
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

async function deleteManualEntryRows(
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

async function getRecurringGeneratedEntryBounds(
  context: CurrentWorkspaceContext,
  recurringEntryId: string,
  db: DbExecutor = getDb(),
) {
  const [earliestVersionRow, earliestGeneratedRow, latestGeneratedRow] = await Promise.all([
    db
      .select({
        effectiveStartMonth: recurringEntryVersions.effectiveStartMonth,
      })
      .from(recurringEntryVersions)
      .where(eq(recurringEntryVersions.recurringEntryId, recurringEntryId))
      .orderBy(asc(recurringEntryVersions.effectiveStartMonth))
      .limit(1),
    db
      .select({
        eventDate: manualEntries.eventDate,
      })
      .from(manualEntries)
      .where(
        and(
          eq(manualEntries.workspaceId, context.workspaceId),
          eq(manualEntries.sourceType, "recurring_generated"),
          eq(manualEntries.sourceId, recurringEntryId),
        ),
      )
      .orderBy(asc(manualEntries.eventDate))
      .limit(1),
    db
      .select({
        eventDate: manualEntries.eventDate,
      })
      .from(manualEntries)
      .where(
        and(
          eq(manualEntries.workspaceId, context.workspaceId),
          eq(manualEntries.sourceType, "recurring_generated"),
          eq(manualEntries.sourceId, recurringEntryId),
        ),
      )
      .orderBy(desc(manualEntries.eventDate))
      .limit(1),
  ]);

  return {
    earliestVersionMonth: earliestVersionRow[0]?.effectiveStartMonth ?? null,
    earliestGeneratedMonth: earliestGeneratedRow[0]?.eventDate ?? null,
    latestGeneratedMonth: latestGeneratedRow[0]?.eventDate ?? null,
  };
}

async function rematerializeRecurringVersionRange(
  context: CurrentWorkspaceContext,
  recurringEntryId: string,
  startMonth: string,
  endMonthHint: string | null,
  db: DbExecutor,
) {
  const currentMonth = currentMonthString();
  const bounds = await getRecurringGeneratedEntryBounds(context, recurringEntryId, db);
  const defaultEndMonth =
    bounds.latestGeneratedMonth && bounds.latestGeneratedMonth > currentMonth
      ? bounds.latestGeneratedMonth
      : currentMonth;
  const endMonth =
    endMonthHint && endMonthHint < defaultEndMonth ? endMonthHint : defaultEndMonth;

  if (startMonth > endMonth) {
    return;
  }

  await materializeRecurringEntriesForRange(context, {
    startMonth,
    endMonth,
    recurringEntryIds: [recurringEntryId],
    allowFutureMonths: true,
  }, db);
}

export async function materializeRecurringEntriesForRange(
  context: CurrentWorkspaceContext,
  input: MaterializeRecurringEntriesInput,
  db: DbExecutor = getDb(),
) {
  const range = clampMaterializationRangeToCurrentMonth(input);

  if (!range) {
    return {
      createdCount: 0,
      updatedCount: 0,
      deletedCount: 0,
    };
  }

  return withRecurringMaterializationLock(context, db, async (tx) => {
    const recurringEntries = await listRecurringEntries(context, tx);
    const activeEntries = recurringEntries.filter(
      (entry) =>
        entry.active &&
        entry.versions.length > 0 &&
        (!input.recurringEntryIds || input.recurringEntryIds.includes(entry.id)),
    );

    if (activeEntries.length === 0) {
      return {
        createdCount: 0,
        updatedCount: 0,
        deletedCount: 0,
      };
    }

    const months = listMonthStringsBetween(range.startMonth, range.endMonth);
    const policy = context.fxPolicy ?? "legacy";
    const rates = policy === "previous-month-v1"
      ? await loadSeededMonthlyRates(tx, months.map(previousMonthFromTransactionDate))
      : new Map();
    const value = createMonthlyAverageNormalizer(context.baseCurrency, createRateLookupFromMap(rates), policy);
    const desiredRows: RecurringGeneratedRowSeed[] = [];

    for (const entry of activeEntries) {
      for (const month of months) {
        const version = entry.versions.find(
          (candidate) =>
            candidate.effectiveStartMonth <= month &&
            (!candidate.effectiveEndMonth || candidate.effectiveEndMonth >= month),
        );

        if (!version || version.recurrenceRule !== "monthly") {
          continue;
        }

        const amount = Number(version.amount);
        const normalized = policy === "previous-month-v1"
          ? value({ amount, fromCurrency: version.currency, transactionDate: month })
          : normalizeGeneratedAmount({
              amount,
              currency: version.currency,
              workspaceCurrency: context.baseCurrency,
              normalizationMode: version.normalizationMode,
            });

        desiredRows.push({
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
        });
      }
    }

    const existingRows = await tx
      .select({
        id: manualEntries.id,
        sourceId: manualEntries.sourceId,
        eventDate: manualEntries.eventDate,
        eventKind: manualEntries.eventKind,
        title: manualEntries.title,
        originalCurrency: manualEntries.originalCurrency,
        originalAmount: manualEntries.originalAmount,
        workspaceCurrency: manualEntries.workspaceCurrency,
        normalizedAmount: manualEntries.normalizedAmount,
        valuationState: manualEntries.valuationState,
        valuationPolicy: manualEntries.valuationPolicy,
        exchangeRateId: manualEntries.exchangeRateId,
        referenceMonth: manualEntries.referenceMonth,
        normalizationRate: manualEntries.normalizationRate,
        normalizationRateSource: manualEntries.normalizationRateSource,
        payerMemberId: manualEntries.payerMemberId,
        personalOwnerMemberId: manualEntries.personalOwnerMemberId,
        receivedByMemberId: manualEntries.receivedByMemberId,
        classificationType: manualEntries.classificationType,
        splitForSettlement: manualEntries.splitForSettlement,
        category: manualEntries.category,
        categoryId: manualEntries.categoryId,
      })
      .from(manualEntries)
      .where(
        and(
          eq(manualEntries.workspaceId, context.workspaceId),
          eq(manualEntries.sourceType, "recurring_generated"),
          gte(manualEntries.eventDate, range.startMonth),
          lte(manualEntries.eventDate, range.endMonth),
          inArray(
            manualEntries.sourceId,
            activeEntries.map((entry) => entry.id),
          ),
        ),
      ).for("update");

    const existingByKey = new Map<string, ExistingGeneratedManualEntryRow>();

    for (const row of existingRows) {
      if (!row.sourceId || !row.eventDate) {
        continue;
      }

      existingByKey.set(recurringGeneratedKey(row.sourceId, row.eventDate), row);
    }

    const overrides =
      existingRows.length === 0
        ? []
        : await tx
            .select({
              manualEntryId: manualEntryOverrides.manualEntryId,
              type: manualEntryOverrides.overrideType,
              newValueJson: manualEntryOverrides.newValueJson,
            })
            .from(manualEntryOverrides)
            .where(
              inArray(manualEntryOverrides.manualEntryId, existingRows.map((row) => row.id)),
            );
    const amountOverrides = new Set<string>();
    const categoryOverrides = new Set<string>();
    const payerOverrides = new Map<string, string | null>();
    for (const override of overrides) {
      if (override.type === "amount") amountOverrides.add(override.manualEntryId);
      if (override.type === "category") categoryOverrides.add(override.manualEntryId);
      if (override.type === "payer") {
        const payer = payerMemberIdFromOverride(override.newValueJson);
        if (payer !== undefined) payerOverrides.set(override.manualEntryId, payer);
      }
    }

    const settlementAffectingEdits: string[] = [];
    const affectedManualEntryIds = new Set<string>();
    let createdCount = 0;
    let updatedCount = 0;

    for (const row of desiredRows) {
      const key = recurringGeneratedKey(row.sourceId, row.eventDate);
      const existingRow = existingByKey.get(key);

      if (existingRow) {
        existingByKey.delete(key);
        const payerOverride = classificationAllowsPayer(row.classificationType)
          ? payerOverrides.get(existingRow.id)
          : undefined;
        if (payerOverride !== undefined) row.payerMemberId = payerOverride;
        if (categoryOverrides.has(existingRow.id)) {
          row.category = existingRow.category;
          row.categoryId = existingRow.categoryId;
        }
        if (amountOverrides.has(existingRow.id)) {
          row.originalAmount = existingRow.originalAmount;
          row.originalCurrency = existingRow.originalCurrency;
          row.workspaceCurrency = existingRow.workspaceCurrency;
        }

        // Rate publication and history repair own valuation changes. Regenerating
        // an unchanged occurrence must preserve its applied snapshot and splits.
        const sameValuationInputs =
          existingRow.originalCurrency === row.originalCurrency &&
          existingRow.workspaceCurrency === row.workspaceCurrency &&
          existingRow.originalAmount === row.originalAmount;
        if (sameValuationInputs) {
          row.normalizedAmount = existingRow.normalizedAmount;
          row.normalizationRate = existingRow.normalizationRate;
          row.normalizationRateSource = existingRow.normalizationRateSource;
          row.valuationState = existingRow.valuationState;
          row.valuationPolicy = existingRow.valuationPolicy;
          row.referenceMonth = existingRow.referenceMonth;
          row.exchangeRateId = existingRow.exchangeRateId;
        }

        if (generatedManualEntryMatches(existingRow, row)) {
          continue;
        }

        if (!sameValuationInputs ||
            existingRow.eventKind !== row.eventKind ||
            existingRow.classificationType !== row.classificationType ||
            existingRow.payerMemberId !== row.payerMemberId ||
            existingRow.splitForSettlement !== row.splitForSettlement) {
          settlementAffectingEdits.push(existingRow.id);
        }

        await tx
          .update(manualEntries)
          .set({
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
            updatedAt: new Date(),
          })
          .where(eq(manualEntries.id, existingRow.id));

        affectedManualEntryIds.add(existingRow.id);
        updatedCount += 1;
        continue;
      }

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

      affectedManualEntryIds.add(createdRow.id);
      createdCount += 1;
    }

    if (policy === "previous-month-v1") {
      await requestMissingFxRates(tx, desiredRows.flatMap(row =>
        row.valuationState === "pending" && row.referenceMonth
          ? [{baseCurrency: row.originalCurrency, quoteCurrency: row.workspaceCurrency, yearMonth: row.referenceMonth}]
          : []
      ));
    }

    const staleRows = Array.from(existingByKey.values());
    const staleManualEntryIds = staleRows.map((row) => row.id);

    await assertRecurringSplitsEditable(context, tx, settlementAffectingEdits);

    if (staleManualEntryIds.length > 0) {
      await deleteManualEntryRows(context, tx, staleManualEntryIds);
      staleManualEntryIds.forEach((id) => affectedManualEntryIds.add(id));
    }

    if (affectedManualEntryIds.size > 0) {
      await syncManualEntryExpenseEvents(
        context,
        Array.from(affectedManualEntryIds),
        tx,
      );
    }

    return {
      createdCount,
      updatedCount,
      deletedCount: staleManualEntryIds.length,
    };
  });
}

async function deleteRecurringGeneratedEntriesFromMonth(
  context: CurrentWorkspaceContext,
  recurringEntryId: string,
  startMonth: string,
  db: DbExecutor,
) {
  const normalizedStartMonth = normalizeMonthString(startMonth);

  return withRecurringMaterializationLock(context, db, async (tx) => {
    const rows = await tx
      .select({
        id: manualEntries.id,
      })
      .from(manualEntries)
      .where(
        and(
          eq(manualEntries.workspaceId, context.workspaceId),
          eq(manualEntries.sourceType, "recurring_generated"),
          eq(manualEntries.sourceId, recurringEntryId),
          gte(manualEntries.eventDate, normalizedStartMonth),
        ),
      );

    const manualEntryIds = rows.map((row) => row.id);

    if (manualEntryIds.length === 0) {
      return {
        deletedCount: 0,
      };
    }

    await deleteManualEntryRows(context, tx, manualEntryIds);
    await syncManualEntryExpenseEvents(context, manualEntryIds, tx);

    return {
      deletedCount: manualEntryIds.length,
    };
  });
}

export async function listRecurringEntries(
  context: CurrentWorkspaceContext,
  db: DbExecutor = getDb(),
) {
  const [entries, versions, members] = await Promise.all([
    db
      .select({
        id: manualRecurringExpenses.id,
        title: manualRecurringExpenses.title,
        eventKind: manualRecurringExpenses.eventKind,
        payerMemberId: manualRecurringExpenses.payerMemberId,
        personalOwnerMemberId: manualRecurringExpenses.personalOwnerMemberId,
        receivedByMemberId: manualRecurringExpenses.receivedByMemberId,
        classificationType: manualRecurringExpenses.classificationType,
        splitForSettlement: manualRecurringExpenses.splitForSettlement,
        category: manualRecurringExpenses.category,
        categoryId: manualRecurringExpenses.categoryId,
        active: manualRecurringExpenses.active,
      })
      .from(manualRecurringExpenses)
      .where(eq(manualRecurringExpenses.workspaceId, context.workspaceId))
      .orderBy(desc(manualRecurringExpenses.createdAt)),
    db
      .select({
        id: recurringEntryVersions.id,
        recurringEntryId: recurringEntryVersions.recurringEntryId,
        effectiveStartMonth: recurringEntryVersions.effectiveStartMonth,
        effectiveEndMonth: recurringEntryVersions.effectiveEndMonth,
        amount: recurringEntryVersions.amount,
        currency: recurringEntryVersions.currency,
        normalizationMode: recurringEntryVersions.normalizationMode,
        recurrenceRule: recurringEntryVersions.recurrenceRule,
        notes: recurringEntryVersions.notes,
      })
      .from(recurringEntryVersions)
      .innerJoin(
        manualRecurringExpenses,
        eq(manualRecurringExpenses.id, recurringEntryVersions.recurringEntryId),
      )
      .where(eq(manualRecurringExpenses.workspaceId, context.workspaceId))
      .orderBy(
        desc(recurringEntryVersions.effectiveStartMonth),
        desc(recurringEntryVersions.createdAt),
      ),
    listWorkspaceMembers(context, db),
  ]);

  const memberNames = new Map(members.map((member) => [member.id, member.displayName]));
  const versionsByEntryId = new Map<string, RecurringEntryVersionItem[]>();

  for (const version of versions) {
    const mappedVersion = mapVersion(version);
    const current = versionsByEntryId.get(version.recurringEntryId) ?? [];
    current.push(mappedVersion);
    versionsByEntryId.set(version.recurringEntryId, current);
  }

  const currentMonth = currentMonthString();

  return entries.map<RecurringEntryItem>((entry) => {
    const entryVersions = versionsByEntryId.get(entry.id) ?? [];
    const currentVersion =
      entryVersions.find(
        (version) =>
          version.effectiveStartMonth <= currentMonth &&
          (!version.effectiveEndMonth || version.effectiveEndMonth >= currentMonth),
      ) ?? entryVersions[0] ?? null;

    return {
      id: entry.id,
      title: entry.title,
      eventKind: entry.eventKind,
      payerMemberId: entry.payerMemberId,
      payerMemberName: entry.payerMemberId
        ? memberNames.get(entry.payerMemberId) ?? null
        : null,
      personalOwnerMemberId: entry.personalOwnerMemberId,
      personalOwnerName: entry.personalOwnerMemberId
        ? memberNames.get(entry.personalOwnerMemberId) ?? null
        : null,
      receivedByMemberId: entry.receivedByMemberId,
      receivedByName: entry.receivedByMemberId
        ? memberNames.get(entry.receivedByMemberId) ?? null
        : null,
      classificationType: entry.classificationType,
      splitForSettlement: Boolean(entry.splitForSettlement),
      category: entry.category,
      categoryId: entry.categoryId,
      active: entry.active,
      versions: entryVersions,
      currentVersion,
    };
  });
}

export async function listGeneratedManualEntries(
  context: CurrentWorkspaceContext,
  input: GenerateEntriesInput,
  db: DbExecutor = getDb(),
) {
  const startMonth = normalizeMonthString(input.startMonth);
  const endMonth = normalizeMonthString(input.endMonth);
  assertMonthRange(startMonth, endMonth);
  const members = await listWorkspaceMembers(context, db);
  const memberNames = new Map(members.map((member) => [member.id, member.displayName]));

  const entries = await db
    .select({
      id: manualEntries.id,
      sourceId: manualEntries.sourceId,
      title: manualEntries.title,
      eventKind: manualEntries.eventKind,
      originalAmount: manualEntries.originalAmount,
      originalCurrency: manualEntries.originalCurrency,
      normalizedAmount: manualEntries.normalizedAmount,
      valuationState: manualEntries.valuationState,
      workspaceCurrency: manualEntries.workspaceCurrency,
      payerMemberId: manualEntries.payerMemberId,
      personalOwnerMemberId: manualEntries.personalOwnerMemberId,
      receivedByMemberId: manualEntries.receivedByMemberId,
      classificationType: manualEntries.classificationType,
      splitForSettlement: manualEntries.splitForSettlement,
      category: manualEntries.category,
      categoryId: manualEntries.categoryId,
      eventDate: manualEntries.eventDate,
    })
    .from(manualEntries)
    .where(
      and(
        eq(manualEntries.workspaceId, context.workspaceId),
        eq(manualEntries.sourceType, "recurring_generated"),
        gte(manualEntries.eventDate, startMonth),
        lte(manualEntries.eventDate, endMonth),
      ),
    )
    .orderBy(desc(manualEntries.eventDate), desc(manualEntries.createdAt));

  return entries.map<GeneratedManualEntryItem>((entry) => ({
    id: entry.id,
    sourceId: entry.sourceId,
    title: entry.title,
    eventKind: entry.eventKind,
    originalAmount: entry.originalAmount,
    originalCurrency: entry.originalCurrency,
    normalizedAmount: entry.normalizedAmount,
    valuationState: entry.valuationState,
    workspaceCurrency: entry.workspaceCurrency,
    payerMemberId: entry.payerMemberId,
    payerMemberName: entry.payerMemberId ? memberNames.get(entry.payerMemberId) ?? null : null,
    personalOwnerMemberId: entry.personalOwnerMemberId,
    personalOwnerName: entry.personalOwnerMemberId
      ? memberNames.get(entry.personalOwnerMemberId) ?? null
      : null,
    receivedByMemberId: entry.receivedByMemberId,
    receivedByName: entry.receivedByMemberId
      ? memberNames.get(entry.receivedByMemberId) ?? null
      : null,
    classificationType: entry.classificationType,
    splitForSettlement: Boolean(entry.splitForSettlement),
    category: entry.category,
    categoryId: entry.categoryId,
    eventDate: entry.eventDate,
  }));
}

export async function createRecurringEntry(
  context: CurrentWorkspaceContext,
  input: CreateRecurringEntryInput,
  db: DbExecutor = getDb(),
) {
  const payerMemberId = normalizeOptionalText(input.payerMemberId);
  const personalOwnerMemberId = normalizeOptionalText(input.personalOwnerMemberId);
  const receivedByMemberId = normalizeOptionalText(input.receivedByMemberId);
  const splitForSettlement = normalizeSplitForSettlement(
    input.classificationType,
    input.splitForSettlement,
  );
  const category = normalizeOptionalWorkspaceCategoryName(input.category);
  const notes = normalizeOptionalText(input.notes);
  const effectiveStartMonth = normalizeMonthString(input.effectiveStartMonth);
  const currency = normalizeCurrencyCode(input.currency);
  const normalizationMode = getEffectiveNormalizationMode({
    mode: context.fxPolicy === "previous-month-v1" ? "monthly_average" : input.normalizationMode,
    currency,
    workspaceCurrency: context.baseCurrency,
  });
  const attribution = normalizeMemberAttribution({
    classificationType: input.classificationType,
    personalOwnerMemberId,
    paidByMemberId: payerMemberId,
    receivedByMemberId,
  });
  const activeMemberCount = (await listWorkspaceMembers(context, db)).length;

  validateRecurringClassification({
    eventKind: input.eventKind,
    classificationType: input.classificationType,
    personalOwnerMemberId,
    payerMemberId,
    receivedByMemberId,
    splitForSettlement,
    activeMemberCount,
  });
  await assertWorkspaceMember(context, personalOwnerMemberId, db);
  await assertWorkspaceMember(context, payerMemberId, db);
  await assertWorkspaceMember(context, receivedByMemberId, db);
  const savedCategory = await resolveWorkspaceCategory(context, {
    categoryId: input.categoryId,
    categoryName: category,
  }, db);

  const entry = await db.transaction(async (tx) => {
    const [entry] = await tx
      .insert(manualRecurringExpenses)
      .values({
        workspaceId: context.workspaceId,
        title: input.title.trim(),
        eventKind: input.eventKind,
        payerMemberId: attribution.paidByMemberId,
        personalOwnerMemberId: attribution.personalOwnerMemberId,
        receivedByMemberId: attribution.receivedByMemberId,
        classificationType: input.classificationType,
        splitForSettlement,
        category: savedCategory?.name ?? null,
        categoryId: savedCategory?.id ?? null,
        active: true,
      })
      .returning({
        id: manualRecurringExpenses.id,
      });

    await tx.insert(recurringEntryVersions).values({
      recurringEntryId: entry.id,
      effectiveStartMonth,
      effectiveEndMonth: null,
      amount: input.amount.toFixed(6),
      currency,
      normalizationMode,
      recurrenceRule: input.recurrenceRule,
      notes,
    });

    return entry;
  });

  if (effectiveStartMonth <= currentMonthString()) {
    await materializeRecurringEntriesForRange(context, {
      startMonth: effectiveStartMonth,
      endMonth: currentMonthString(),
      recurringEntryIds: [entry.id],
    }, db);
  }

  return entry;
}

export async function deleteRecurringEntry(
  context: CurrentWorkspaceContext,
  recurringEntryId: string,
  db: DbExecutor = getDb(),
) {
  await assertWorkspaceRecurringEntry(context, recurringEntryId, db);

  await withRecurringMaterializationLock(context, db, async (tx) => {
    const generatedRows = await tx
      .select({
        id: manualEntries.id,
      })
      .from(manualEntries)
      .where(
        and(
          eq(manualEntries.workspaceId, context.workspaceId),
          eq(manualEntries.sourceType, "recurring_generated"),
          eq(manualEntries.sourceId, recurringEntryId),
        ),
      );

    const manualEntryIds = generatedRows.map((row) => row.id);

    if (manualEntryIds.length > 0) {
      await deleteManualEntryRows(context, tx, manualEntryIds);
      await syncManualEntryExpenseEvents(context, manualEntryIds, tx);
    }

    await tx
      .delete(recurringEntryVersions)
      .where(eq(recurringEntryVersions.recurringEntryId, recurringEntryId));

    await tx
      .delete(manualRecurringExpenses)
      .where(eq(manualRecurringExpenses.id, recurringEntryId));
  });

  return {
    recurringEntryId,
  };
}

export async function updateRecurringEntry(
  context: CurrentWorkspaceContext,
  recurringEntryId: string,
  input: UpdateRecurringEntryInput,
  db: DbExecutor = getDb(),
) {
  return withRecurringMaterializationLock(context, db, async (tx) => {
    const payerMemberId = normalizeOptionalText(input.payerMemberId);
    const personalOwnerMemberId = normalizeOptionalText(input.personalOwnerMemberId);
    const receivedByMemberId = normalizeOptionalText(input.receivedByMemberId);
    const splitForSettlement = normalizeSplitForSettlement(
      input.classificationType,
      input.splitForSettlement,
    );
    const category = normalizeOptionalWorkspaceCategoryName(input.category);
    const attribution = normalizeMemberAttribution({
      classificationType: input.classificationType,
      personalOwnerMemberId,
      paidByMemberId: payerMemberId,
      receivedByMemberId,
    });
    const activeMemberCount = (await listWorkspaceMembers(context, tx)).length;

    await assertWorkspaceRecurringEntry(context, recurringEntryId, tx);
    validateRecurringClassification({
      eventKind: input.eventKind,
      classificationType: input.classificationType,
      personalOwnerMemberId,
      payerMemberId,
      receivedByMemberId,
      splitForSettlement,
      activeMemberCount,
    });
    await assertWorkspaceMember(context, personalOwnerMemberId, tx);
    await assertWorkspaceMember(context, payerMemberId, tx);
    await assertWorkspaceMember(context, receivedByMemberId, tx);
    const savedCategory = await resolveWorkspaceCategory(context, {
      categoryId: input.categoryId,
      categoryName: category,
    }, tx);

    const existingVersions = await listRecurringVersions(recurringEntryId, tx);
    const openingVersion = existingVersions[0];

    if (!openingVersion) {
      throw new Error("This recurring rule is missing an amount to update.");
    }

    const nextStartMonth = input.effectiveStartMonth
      ? normalizeMonthString(input.effectiveStartMonth)
      : openingVersion.effectiveStartMonth;
    const followingVersion = existingVersions[1];

    if (followingVersion && nextStartMonth >= followingVersion.effectiveStartMonth) {
      throw new Error("The starting month must be before the next scheduled amount change.");
    }

    await tx
      .update(manualRecurringExpenses)
      .set({
        title: input.title.trim(),
        eventKind: input.eventKind,
        payerMemberId: attribution.paidByMemberId,
        personalOwnerMemberId: attribution.personalOwnerMemberId,
        receivedByMemberId: attribution.receivedByMemberId,
        classificationType: input.classificationType,
        splitForSettlement,
        category: savedCategory?.name ?? null,
        categoryId: savedCategory?.id ?? null,
        active: input.active,
        updatedAt: new Date(),
      })
      .where(eq(manualRecurringExpenses.id, recurringEntryId));

    const previousStartMonth = openingVersion.effectiveStartMonth;

    if (nextStartMonth !== openingVersion.effectiveStartMonth) {
      await tx
        .update(recurringEntryVersions)
        .set({
          effectiveStartMonth: nextStartMonth,
          updatedAt: new Date(),
        })
        .where(eq(recurringEntryVersions.id, openingVersion.id));
    }

    if (input.active) {
      const bounds = await getRecurringGeneratedEntryBounds(context, recurringEntryId, tx);
      const startMonth = earlierMonthString(
        previousStartMonth,
        nextStartMonth,
        bounds.earliestVersionMonth,
        bounds.earliestGeneratedMonth,
      );
      const currentMonth = currentMonthString();
      const endMonth =
        bounds.latestGeneratedMonth && bounds.latestGeneratedMonth > currentMonth
          ? bounds.latestGeneratedMonth
          : currentMonth;

      if (startMonth && startMonth <= endMonth) {
        await materializeRecurringEntriesForRange(context, {
          startMonth,
          endMonth,
          recurringEntryIds: [recurringEntryId],
          allowFutureMonths: true,
        }, tx);
      }
    } else {
      await deleteRecurringGeneratedEntriesFromMonth(
        context,
        recurringEntryId,
        currentMonthString(),
        tx,
      );
    }

    if (input.versionUpdate) {
      await updateRecurringEntryVersion(context, { ...input.versionUpdate, recurringEntryId }, tx);
    }

    return {
      recurringEntryId,
    };
  });
}

export async function createRecurringEntryVersion(
  context: CurrentWorkspaceContext,
  input: CreateRecurringVersionInput,
  db: DbExecutor = getDb(),
) {
  return withRecurringMaterializationLock(context, db, async (tx) => {
    const recurringEntry = await assertWorkspaceRecurringEntry(context, input.recurringEntryId, tx);
    const effectiveStartMonth = normalizeMonthString(input.effectiveStartMonth);
    const notes = normalizeOptionalText(input.notes);
    const currency = normalizeCurrencyCode(input.currency);
    const normalizationMode = getEffectiveNormalizationMode({
      mode: context.fxPolicy === "previous-month-v1" ? "monthly_average" : input.normalizationMode,
      currency,
      workspaceCurrency: context.baseCurrency,
    });
    const previousMonth = previousMonthString(effectiveStartMonth);
    const currentMonth = currentMonthString();

    if (effectiveStartMonth <= currentMonth) {
      throw new Error("A scheduled amount change has to start in a future month. To change when this rule began, edit Starts on the rule itself.");
    }

    const existingVersions = await tx
      .select({
        id: recurringEntryVersions.id,
        effectiveStartMonth: recurringEntryVersions.effectiveStartMonth,
        effectiveEndMonth: recurringEntryVersions.effectiveEndMonth,
      })
      .from(recurringEntryVersions)
      .where(eq(recurringEntryVersions.recurringEntryId, recurringEntry.id))
      .orderBy(asc(recurringEntryVersions.effectiveStartMonth));

    if (existingVersions.some((version) => version.effectiveStartMonth === effectiveStartMonth)) {
      throw new Error("A version already starts in that month.");
    }

    const previousVersion = [...existingVersions]
      .reverse()
      .find((version) => version.effectiveStartMonth < effectiveStartMonth);
    const nextVersion = existingVersions.find(
      (version) => version.effectiveStartMonth > effectiveStartMonth,
    );

    if (!previousVersion) {
      throw new Error("A scheduled amount change has to start after the month this rule began. To move the start earlier, edit Starts on the rule itself.");
    }

    await tx
      .update(recurringEntryVersions)
      .set({
        effectiveEndMonth: previousMonth,
        updatedAt: new Date(),
      })
      .where(eq(recurringEntryVersions.id, previousVersion.id));

    await tx.insert(recurringEntryVersions).values({
      recurringEntryId: recurringEntry.id,
      effectiveStartMonth,
      effectiveEndMonth: nextVersion ? previousMonthString(nextVersion.effectiveStartMonth) : null,
      amount: input.amount.toFixed(6),
      currency,
      normalizationMode,
      recurrenceRule: input.recurrenceRule,
      notes,
    });

    const bounds = await getRecurringGeneratedEntryBounds(context, recurringEntry.id, tx);

    if (bounds.latestGeneratedMonth && bounds.latestGeneratedMonth >= effectiveStartMonth) {
      await materializeRecurringEntriesForRange(context, {
        startMonth: effectiveStartMonth,
        endMonth: bounds.latestGeneratedMonth,
        recurringEntryIds: [recurringEntry.id],
        allowFutureMonths: true,
      }, tx);
    }

    return {
      recurringEntryId: recurringEntry.id,
    };
  });
}

export async function updateRecurringEntryVersion(
  context: CurrentWorkspaceContext,
  input: UpdateRecurringVersionInput,
  db: DbExecutor = getDb(),
) {
  return withRecurringMaterializationLock(context, db, async (tx) => {
    if (input.amount <= 0) {
      throw new Error("Amount must be greater than zero.");
    }

    const recurringEntry = await assertWorkspaceRecurringEntry(context, input.recurringEntryId, tx);
    const versions = await listRecurringVersions(recurringEntry.id, tx);
    const version = versions.find((candidate) => candidate.id === input.versionId);

    if (!version) {
      throw new Error("That amount period was not found on this rule.");
    }

    const currency = normalizeCurrencyCode(input.currency);
    const normalizationMode = getEffectiveNormalizationMode({
      mode: context.fxPolicy === "previous-month-v1" ? "monthly_average" : input.normalizationMode,
      currency,
      workspaceCurrency: context.baseCurrency,
    });
    const notes = normalizeOptionalText(input.notes);

    await tx
      .update(recurringEntryVersions)
      .set({
        amount: input.amount.toFixed(6),
        currency,
        normalizationMode,
        notes,
        updatedAt: new Date(),
      })
      .where(eq(recurringEntryVersions.id, version.id));

    await rematerializeRecurringVersionRange(
      context,
      recurringEntry.id,
      version.effectiveStartMonth,
      version.effectiveEndMonth,
      tx,
    );

    return {
      recurringEntryId: recurringEntry.id,
      versionId: version.id,
    };
  });
}

export async function deleteRecurringEntryVersion(
  context: CurrentWorkspaceContext,
  recurringEntryId: string,
  versionId: string,
  db: DbExecutor = getDb(),
) {
  return withRecurringMaterializationLock(context, db, async (tx) => {
    const recurringEntry = await assertWorkspaceRecurringEntry(context, recurringEntryId, tx);
    const versions = await listRecurringVersions(recurringEntry.id, tx);
    const versionIndex = versions.findIndex((candidate) => candidate.id === versionId);
    const version = versions[versionIndex];

    if (!version) {
      throw new Error("That amount period was not found on this rule.");
    }

    if (versions.length === 1) {
      throw new Error("A rule needs at least one amount. Edit this amount instead of removing it.");
    }

    const currentMonth = currentMonthString();

    if (version.effectiveStartMonth <= currentMonth) {
      throw new Error("You can only remove an amount change that has not started yet.");
    }

    const previousVersion = versions[versionIndex - 1];

    if (!previousVersion) {
      throw new Error("The first amount period cannot be removed. Change Starts on the rule instead.");
    }

    const nextVersion = versions[versionIndex + 1];

    await tx
      .update(recurringEntryVersions)
      .set({
        effectiveEndMonth: nextVersion
          ? previousMonthString(nextVersion.effectiveStartMonth)
          : null,
        updatedAt: new Date(),
      })
      .where(eq(recurringEntryVersions.id, previousVersion.id));

    await tx
      .delete(recurringEntryVersions)
      .where(eq(recurringEntryVersions.id, version.id));

    await rematerializeRecurringVersionRange(
      context,
      recurringEntry.id,
      version.effectiveStartMonth,
      version.effectiveEndMonth,
      tx,
    );

    return {
      recurringEntryId: recurringEntry.id,
      versionId: version.id,
    };
  });
}

export async function generateRecurringEntriesForPeriod(
  context: CurrentWorkspaceContext,
  input: GenerateEntriesInput,
  db: DbExecutor = getDb(),
) {
  const result = await materializeRecurringEntriesForRange(context, {
    ...input,
    allowFutureMonths: true,
  }, db);

  return {
    createdCount: result.createdCount,
  };
}

export async function getRecurringPageData(
  context: CurrentWorkspaceContext,
  input?: Partial<GenerateEntriesInput>,
  db: DbExecutor = getDb(),
) {
  const startMonth = input?.startMonth ? normalizeMonthString(input.startMonth) : currentMonthString();
  const endMonth = input?.endMonth ? normalizeMonthString(input.endMonth) : currentMonthString();
  assertMonthRange(startMonth, endMonth);

  await materializeRecurringEntriesForRange(context, {
    startMonth,
    endMonth,
  }, db);

  const [members, categoryCatalog, recurringEntries, generatedEntries] = await Promise.all([
    listWorkspaceMembers(context, db),
    listWorkspaceCategories(context, db),
    listRecurringEntries(context, db),
    listGeneratedManualEntries(context, {
      startMonth,
      endMonth,
    }, db),
  ]);

  return {
    workspaceCurrency: context.baseCurrency,
    fxPolicy: context.fxPolicy,
    members,
    categories: categoryCatalog.map((category) => category.name),
    categoryCatalog,
    recurringEntries,
    generatedEntries,
  };
}
