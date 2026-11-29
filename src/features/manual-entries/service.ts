import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";

import { getDb, type DbExecutor } from "@/db";
import { manualEntries, manualEntryOverrides, workspaceMembers } from "@/db/schema";
import { normalizeAmountToWorkspaceCurrency } from "@/features/currency/normalize";
import { listManualEntryAllocationStates } from "@/features/expenses/allocation";
import {
  getEventKindClassificationValidationMessage,
  getMemberAttributionValidationMessage,
  getSplitForSettlementValidationMessage,
  normalizeMemberAttribution,
  normalizeSplitForSettlement,
} from "@/features/expenses/payer";
import { listWorkspaceMembers } from "@/features/expenses/queries";
import { acquireRecurringMaterializationLock } from "@/features/recurring/materialization-lock";
import { listSettledSourceEvents, SettledSplitConflictError } from "@/features/shared-settlements/conflict";
import { syncManualEntryExpenseEvents } from "@/features/reporting/expense-events";
import {
  normalizeOptionalWorkspaceCategoryName,
  resolveWorkspaceCategory,
} from "@/features/workspaces/categories";
import { addMonths, monthKey } from "@/lib/dates/months";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import type {
  OneTimeManualEntryClassificationType,
  OneTimeManualEntryEventKind,
} from "@/features/manual-entries/constants";
import { ONE_TIME_MANUAL_ENTRY_CLASSIFICATION_TYPES } from "@/features/manual-entries/constants";
import type { OneTimeManualEntryItem } from "@/features/manual-entries/types";

type CreateOneTimeManualEntryInput = {
  title: string;
  eventKind: OneTimeManualEntryEventKind;
  personalOwnerMemberId?: string | null;
  payerMemberId?: string | null;
  receivedByMemberId?: string | null;
  classificationType: OneTimeManualEntryClassificationType;
  splitForSettlement?: boolean | null;
  category?: string | null;
  categoryId?: string | null;
  amount: number;
  eventDate: string;
};

type UpdateOneTimeManualEntryInput = CreateOneTimeManualEntryInput;

function normalizeOptionalText(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function normalizeDateInput(value: string) {
  const trimmed = value.trim();
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Manual entry date must use YYYY-MM-DD.");
  }

  return trimmed;
}

async function assertWorkspaceMember(
  context: CurrentWorkspaceContext,
  memberId: string | null,
  db: DbExecutor,
) {
  if (!memberId) {
    return;
  }

  const member = await db.query.workspaceMembers.findFirst({
    where: and(
      eq(workspaceMembers.id, memberId),
      eq(workspaceMembers.workspaceId, context.workspaceId),
      eq(workspaceMembers.isActive, true),
    ),
  });

  if (!member) {
    throw new Error("Selected member does not belong to the current workspace.");
  }
}

async function assertWorkspaceOneTimeManualEntry(
  context: CurrentWorkspaceContext,
  manualEntryId: string,
  db: DbExecutor,
) {
  const entry = await db.query.manualEntries.findFirst({
    where: and(
      eq(manualEntries.id, manualEntryId),
      eq(manualEntries.workspaceId, context.workspaceId),
      eq(manualEntries.sourceType, "one_time_manual"),
    ),
  });

  if (!entry) {
    throw new Error("One-time manual entry was not found in the current workspace.");
  }

  return entry;
}

function validateOneTimeManualEntry(input: {
  eventKind: OneTimeManualEntryEventKind;
  classificationType: OneTimeManualEntryClassificationType;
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

export async function listOneTimeManualEntries(
  context: CurrentWorkspaceContext,
  db: DbExecutor = getDb(),
  options?: { month?: string },
): Promise<OneTimeManualEntryItem[]> {
  const filters = [
    eq(manualEntries.workspaceId, context.workspaceId),
    eq(manualEntries.sourceType, "one_time_manual"),
    inArray(
      manualEntries.classificationType,
      ONE_TIME_MANUAL_ENTRY_CLASSIFICATION_TYPES,
    ),
  ];
  if (options?.month && /^\d{4}-\d{2}$/.test(options.month)) {
    const monthStart = `${options.month}-01`;
    const nextMonthStart = monthKey(addMonths(new Date(`${monthStart}T00:00:00.000Z`), 1));
    filters.push(gte(manualEntries.eventDate, monthStart));
    filters.push(lt(manualEntries.eventDate, nextMonthStart));
  }

  const entries = await db
    .select({
      id: manualEntries.id,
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
    .where(and(...filters))
    .orderBy(desc(manualEntries.eventDate), desc(manualEntries.createdAt));
  const [members, allocationStatesByManualEntryId] = await Promise.all([
    listWorkspaceMembers(context, db),
    listManualEntryAllocationStates(
      context,
      entries.map((entry) => entry.id),
      db,
    ),
  ]);

  const memberNames = new Map(members.map((member) => [member.id, member.displayName]));

  return entries.map((entry) => ({
    id: entry.id,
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
    classificationType: entry.classificationType as OneTimeManualEntryClassificationType,
    splitForSettlement: Boolean(entry.splitForSettlement),
    category: entry.category,
    categoryId: entry.categoryId,
    eventDate: entry.eventDate,
    allocation: allocationStatesByManualEntryId.get(entry.id) ?? null,
  }));
}

export async function createOneTimeManualEntry(
  context: CurrentWorkspaceContext,
  input: CreateOneTimeManualEntryInput,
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
  const eventDate = normalizeDateInput(input.eventDate);
  const attribution = normalizeMemberAttribution({
    classificationType: input.classificationType,
    personalOwnerMemberId,
    paidByMemberId: payerMemberId,
    receivedByMemberId,
  });
  const activeMemberCount = (await listWorkspaceMembers(context, db)).length;

  validateOneTimeManualEntry({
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

  const normalized = normalizeAmountToWorkspaceCurrency({
    amount: input.amount,
    fromCurrency: context.baseCurrency,
    toCurrency: context.baseCurrency,
    monthlyAverageRate: 1,
    rateSource: "same-currency",
  });

  return db.transaction(async (tx) => {
    const [entry] = await tx
      .insert(manualEntries)
      .values({
        workspaceId: context.workspaceId,
        sourceType: "one_time_manual",
        sourceId: null,
        eventKind: input.eventKind,
        title: input.title.trim(),
        originalCurrency: context.baseCurrency,
        originalAmount: normalized.originalAmount.toFixed(6),
        workspaceCurrency: context.baseCurrency,
        normalizedAmount: normalized.normalizedAmount.toFixed(6),
        normalizationRate: normalized.normalizationRate.toFixed(8),
        normalizationRateSource: normalized.normalizationRateSource,
        valuationState: "recorded",
        valuationPolicy: context.fxPolicy ?? "legacy",
        payerMemberId: attribution.paidByMemberId,
        personalOwnerMemberId: attribution.personalOwnerMemberId,
        receivedByMemberId: attribution.receivedByMemberId,
        classificationType: input.classificationType,
        splitForSettlement,
        category: savedCategory?.name ?? null,
        categoryId: savedCategory?.id ?? null,
        eventDate,
      })
      .returning({
        id: manualEntries.id,
      });

    await syncManualEntryExpenseEvents(context, [entry.id], tx);

    return {
      manualEntryId: entry.id,
    };
  });
}

export async function updateOneTimeManualEntry(
  context: CurrentWorkspaceContext,
  manualEntryId: string,
  input: UpdateOneTimeManualEntryInput,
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
  const eventDate = normalizeDateInput(input.eventDate);
  const attribution = normalizeMemberAttribution({
    classificationType: input.classificationType,
    personalOwnerMemberId,
    paidByMemberId: payerMemberId,
    receivedByMemberId,
  });
  const activeMemberCount = (await listWorkspaceMembers(context, db)).length;

  validateOneTimeManualEntry({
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

  const normalized = normalizeAmountToWorkspaceCurrency({
    amount: input.amount,
    fromCurrency: context.baseCurrency,
    toCurrency: context.baseCurrency,
    monthlyAverageRate: 1,
    rateSource: "same-currency",
  });

  const normalizedAmount = normalized.normalizedAmount.toFixed(6);
  await db.transaction(async (tx) => {
    await acquireRecurringMaterializationLock(context, tx);
    await assertWorkspaceOneTimeManualEntry(context, manualEntryId, tx);
    const settledEvents = await listSettledSourceEvents(tx, context, "manual", [manualEntryId]);
    if (settledEvents.some(event =>
      input.eventKind !== "expense" ||
      input.classificationType !== "shared" ||
      splitForSettlement !== event.splitForSettlement ||
      event.payerMemberId !== attribution.paidByMemberId ||
      event.workspaceCurrency !== context.baseCurrency ||
      event.totalAmount !== normalizedAmount
    )) {
      throw new SettledSplitConflictError();
    }

    await tx
      .update(manualEntries)
      .set({
        eventKind: input.eventKind,
        title: input.title.trim(),
        originalCurrency: context.baseCurrency,
        originalAmount: normalized.originalAmount.toFixed(6),
        workspaceCurrency: context.baseCurrency,
        normalizedAmount,
        normalizationRate: normalized.normalizationRate.toFixed(8),
        normalizationRateSource: normalized.normalizationRateSource,
        valuationState: "recorded",
        valuationPolicy: context.fxPolicy ?? "legacy",
        payerMemberId: attribution.paidByMemberId,
        personalOwnerMemberId: attribution.personalOwnerMemberId,
        receivedByMemberId: attribution.receivedByMemberId,
        classificationType: input.classificationType,
        splitForSettlement,
        category: savedCategory?.name ?? null,
        categoryId: savedCategory?.id ?? null,
        eventDate,
        updatedAt: new Date(),
      })
      .where(eq(manualEntries.id, manualEntryId));

    await syncManualEntryExpenseEvents(context, [manualEntryId], tx);
  });

  return {
    manualEntryId,
  };
}

export async function deleteOneTimeManualEntry(
  context: CurrentWorkspaceContext,
  manualEntryId: string,
  db: DbExecutor = getDb(),
) {
  await db.transaction(async (tx) => {
    await acquireRecurringMaterializationLock(context, tx);
    await assertWorkspaceOneTimeManualEntry(context, manualEntryId, tx);
    const settledEvents = await listSettledSourceEvents(tx, context, "manual", [manualEntryId]);
    if (settledEvents.length) {
      throw new SettledSplitConflictError();
    }

    const overrideRows = await tx
      .select({
        id: manualEntryOverrides.id,
      })
      .from(manualEntryOverrides)
      .where(eq(manualEntryOverrides.manualEntryId, manualEntryId));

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

    await tx.delete(manualEntries).where(eq(manualEntries.id, manualEntryId));
    await syncManualEntryExpenseEvents(context, [manualEntryId], tx);
  });

  return {
    manualEntryId,
  };
}
