import { and, asc, desc, eq, gte, lte } from "drizzle-orm";

import { getDb, type DbExecutor } from "@/db";
import {
  manualEntries,
  manualRecurringExpenses,
  recurringEntryVersions,
} from "@/db/schema";
import { listWorkspaceMembers } from "@/features/expenses/queries";
import type { NormalizationMode } from "@/features/recurring/constants";
import type {
  GeneratedManualEntryItem,
  RecurringEntryItem,
  RecurringEntryVersionItem,
} from "@/features/recurring/types";
import { currentMonthString, normalizeMonthString } from "@/features/recurring/utils";
import { assertMonthRange } from "@/features/recurring/validation";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export type GenerateEntriesInput = {
  startMonth: string;
  endMonth: string;
};

export async function assertWorkspaceRecurringEntry(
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

export async function listRecurringVersions(recurringEntryId: string, db: DbExecutor) {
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
        amountVaries: manualRecurringExpenses.amountVaries,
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
      amountVaries: entry.amountVaries,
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
