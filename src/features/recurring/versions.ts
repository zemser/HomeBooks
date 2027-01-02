import { asc, eq } from "drizzle-orm";

import { getDb, type DbExecutor } from "@/db";
import { recurringEntryVersions } from "@/db/schema";
import type { NormalizationMode, RecurrenceRule } from "@/features/recurring/constants";
import {
  getRecurringGeneratedEntryBounds,
  materializeRecurringEntriesForRange,
  rematerializeRecurringVersionRange,
  withRecurringMaterializationLock,
} from "@/features/recurring/materialize";
import { getEffectiveNormalizationMode } from "@/features/recurring/normalization";
import { assertWorkspaceRecurringEntry, listRecurringVersions } from "@/features/recurring/queries";
import {
  currentMonthString,
  normalizeMonthString,
  previousMonthString,
} from "@/features/recurring/utils";
import { normalizeCurrencyCode, normalizeOptionalText } from "@/features/recurring/validation";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

type CreateRecurringVersionInput = {
  recurringEntryId: string;
  effectiveStartMonth: string;
  amount: number;
  currency: string;
  normalizationMode: NormalizationMode;
  recurrenceRule: RecurrenceRule;
  notes?: string | null;
};

export type UpdateRecurringVersionInput = {
  recurringEntryId: string;
  versionId: string;
  amount: number;
  currency: string;
  normalizationMode: NormalizationMode;
  notes?: string | null;
};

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
