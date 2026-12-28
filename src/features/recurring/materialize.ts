import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";

import { getDb, type DbExecutor } from "@/db";
import { manualEntries, manualEntryOverrides, recurringEntryVersions } from "@/db/schema";
import { classificationAllowsPayer } from "@/features/expenses/payer";
import { syncManualEntryExpenseEvents } from "@/features/reporting/expense-events";
import {
  assertRecurringSplitsEditable,
  buildGeneratedRowSeed,
  createGeneratedAmountValuer,
  deleteManualEntryRows,
  findCoveringVersion,
  generatedManualEntryMatches,
  insertGeneratedRow,
  payerMemberIdFromOverride,
  recurringGeneratedKey,
  requestPendingGeneratedRates,
  type DbTransaction,
  type ExistingGeneratedManualEntryRow,
  type RecurringGeneratedRowSeed,
} from "@/features/recurring/generated-rows";
import { acquireRecurringMaterializationLock } from "@/features/recurring/materialization-lock";
import { listRecurringEntries, type GenerateEntriesInput } from "@/features/recurring/queries";
import {
  currentMonthString,
  listMonthStringsBetween,
  normalizeMonthString,
} from "@/features/recurring/utils";
import { assertMonthRange } from "@/features/recurring/validation";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export type MaterializeRecurringEntriesInput = GenerateEntriesInput & {
  recurringEntryIds?: string[];
  allowFutureMonths?: boolean;
};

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

export async function withRecurringMaterializationLock<T>(
  context: CurrentWorkspaceContext,
  db: DbExecutor,
  run: (tx: DbTransaction) => Promise<T>,
) {
  return db.transaction(async (tx) => {
    await acquireRecurringMaterializationLock(context, tx);

    return run(tx);
  });
}

export async function getRecurringGeneratedEntryBounds(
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

export async function rematerializeRecurringVersionRange(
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
    const valueAmount = await createGeneratedAmountValuer(context, tx, months);
    const desiredRows: RecurringGeneratedRowSeed[] = [];

    for (const entry of activeEntries) {
      for (const month of months) {
        const version = findCoveringVersion(entry.versions, month);

        if (!version || version.recurrenceRule !== "monthly") {
          continue;
        }

        desiredRows.push(buildGeneratedRowSeed(context, {
          entry,
          version,
          month,
          amount: Number(version.amount),
          valueAmount,
        }));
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

    const amountVariesEntryIds = new Set(activeEntries.filter((entry) => entry.amountVaries).map((entry) => entry.id));
    const rowsToWrite = desiredRows.filter((row) =>
      !amountVariesEntryIds.has(row.sourceId) || existingByKey.has(recurringGeneratedKey(row.sourceId, row.eventDate)));
    const settlementAffectingEdits: string[] = [];
    const affectedManualEntryIds = new Set<string>();
    let createdCount = 0;
    let updatedCount = 0;

    for (const row of rowsToWrite) {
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

      affectedManualEntryIds.add(await insertGeneratedRow(context, tx, row));
      createdCount += 1;
    }

    await requestPendingGeneratedRates(context, tx, rowsToWrite);

    const staleRows = Array.from(existingByKey.values()).filter((row) => !amountVariesEntryIds.has(row.sourceId ?? ""));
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

export async function deleteRecurringGeneratedEntriesFromMonth(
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
