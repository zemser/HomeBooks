import { and, eq } from "drizzle-orm";

import { getDb, type DbExecutor } from "@/db";
import {
  manualEntries,
  manualRecurringExpenses,
  recurringEntryVersions,
} from "@/db/schema";
import type { ClassificationType } from "@/features/expenses/constants";
import {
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
import { deleteManualEntryRows } from "@/features/recurring/generated-rows";
import {
  deleteRecurringGeneratedEntriesFromMonth,
  getRecurringGeneratedEntryBounds,
  materializeRecurringEntriesForRange,
  withRecurringMaterializationLock,
} from "@/features/recurring/materialize";
import {
  assertWorkspaceRecurringEntry,
  listGeneratedManualEntries,
  listRecurringEntries,
  listRecurringVersions,
  type GenerateEntriesInput,
} from "@/features/recurring/queries";
import { updateRecurringEntryVersion, type UpdateRecurringVersionInput } from "@/features/recurring/versions";
import {
  currentMonthString,
  earlierMonthString,
  normalizeMonthString,
} from "@/features/recurring/utils";
import {
  assertMonthRange,
  assertWorkspaceMember,
  normalizeCurrencyCode,
  normalizeOptionalText,
  validateRecurringClassification,
} from "@/features/recurring/validation";

export { RecurringSettlementConflictError } from "@/features/recurring/generated-rows";
export { materializeRecurringEntriesForRange } from "@/features/recurring/materialize";
export { listGeneratedManualEntries, listRecurringEntries } from "@/features/recurring/queries";
export {
  createRecurringEntryVersion,
  deleteRecurringEntryVersion,
  updateRecurringEntryVersion,
} from "@/features/recurring/versions";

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
  amountVaries?: boolean;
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
  amountVaries?: boolean;
  effectiveStartMonth?: string;
  versionUpdate?: Omit<UpdateRecurringVersionInput, "recurringEntryId">;
};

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
        amountVaries: input.amountVaries ?? false,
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
        amountVaries: input.amountVaries,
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
