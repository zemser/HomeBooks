import Big from "big.js";
import { and, eq } from "drizzle-orm";

import { getDb, type DbExecutor } from "@/db";
import { manualEntries, manualEntryOverrides } from "@/db/schema";
import { syncManualEntryExpenseEvents } from "@/features/reporting/expense-events";
import {
  describeEnteredAmountError,
  normalizeEnteredAmountInput,
} from "@/features/recurring/entered-amount";
import {
  buildGeneratedRowSeed,
  createGeneratedAmountValuer,
  findCoveringVersion,
  insertGeneratedRow,
  requestPendingGeneratedRates,
} from "@/features/recurring/generated-rows";
import { withRecurringMaterializationLock } from "@/features/recurring/materialize";
import { listRecurringEntries } from "@/features/recurring/queries";
import { currentMonthString, normalizeMonthString } from "@/features/recurring/utils";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export class VariableRecurringAmountError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409) {
    super(message);
    this.name = "VariableRecurringAmountError";
  }
}

export type RecordVariableRecurringAmountInput = {
  recurringEntryId: string;
  month: string;
  amount: string;
};

export function parseEnteredAmount(value: string) {
  const error = describeEnteredAmountError(value);
  if (error) {
    throw new VariableRecurringAmountError(error, 400);
  }
  return new Big(normalizeEnteredAmountInput(value));
}

export async function recordVariableRecurringAmount(
  context: CurrentWorkspaceContext,
  input: RecordVariableRecurringAmountInput,
  db: DbExecutor = getDb(),
  today: Date = new Date(),
) {
  const amount = parseEnteredAmount(input.amount);
  const month = normalizeMonthString(input.month);
  if (month > currentMonthString(today)) {
    throw new VariableRecurringAmountError("You can enter this amount once the month begins.", 400);
  }

  return withRecurringMaterializationLock(context, db, async (tx) => {
    const entry = (await listRecurringEntries(context, tx)).find((candidate) => candidate.id === input.recurringEntryId);
    if (!entry) {
      throw new VariableRecurringAmountError("Recurring rule not found.", 404);
    }
    if (!entry.active) {
      throw new VariableRecurringAmountError("This rule is paused.", 409);
    }
    if (!entry.amountVaries) {
      throw new VariableRecurringAmountError("This rule adds its amount automatically.", 409);
    }
    const version = findCoveringVersion(entry.versions, month);
    if (!version || version.recurrenceRule !== "monthly") {
      throw new VariableRecurringAmountError("This rule does not cover that month.", 400);
    }

    const [existing] = await tx
      .select({ id: manualEntries.id })
      .from(manualEntries)
      .where(and(
        eq(manualEntries.workspaceId, context.workspaceId),
        eq(manualEntries.sourceType, "recurring_generated"),
        eq(manualEntries.sourceId, entry.id),
        eq(manualEntries.eventDate, month),
      ))
      .limit(1);
    if (existing) {
      throw new VariableRecurringAmountError("An amount is already entered for that month.", 409);
    }

    const row = buildGeneratedRowSeed(context, {
      entry,
      version,
      month,
      amount: Number(amount.toFixed(2)),
      valueAmount: await createGeneratedAmountValuer(context, tx, [month]),
    });
    const manualEntryId = await insertGeneratedRow(context, tx, row);
    await tx.insert(manualEntryOverrides).values({
      manualEntryId,
      overrideType: "amount",
      oldValueJson: { amount: version.amount, currency: version.currency },
      newValueJson: { amount: row.originalAmount, currency: row.originalCurrency },
    });
    await requestPendingGeneratedRates(context, tx, [row]);
    await syncManualEntryExpenseEvents(context, [manualEntryId], tx);

    return {
      recurringEntryId: entry.id,
      month,
      manualEntryId,
      amount: row.originalAmount,
      currency: row.originalCurrency,
    };
  });
}
