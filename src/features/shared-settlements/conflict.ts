import { and, eq, inArray } from "drizzle-orm";
import type { DbExecutor } from "@/db";
import { expenseEvents, sharedExpenseSplits } from "@/db/schema";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export class SettledSplitConflictError extends Error {
  constructor(message = "Reopen the settled split in Settlements before making this change.") {
    super(message);
  }
}

// Call inside the transaction holding the same workspace lock as the settlement writer.
export async function listSettledSourceEvents(
  db: DbExecutor,
  context: CurrentWorkspaceContext,
  sourceType: "manual" | "transaction",
  sourceIds: string[],
) {
  if (!sourceIds.length) return [];

  return db.select({
    sourceId: expenseEvents.sourceId,
    splitForSettlement: expenseEvents.splitForSettlement,
    totalAmount: expenseEvents.totalAmount,
    workspaceCurrency: expenseEvents.workspaceCurrency,
    payerMemberId: expenseEvents.payerMemberId,
  })
    .from(expenseEvents)
    .innerJoin(sharedExpenseSplits, eq(sharedExpenseSplits.expenseEventId, expenseEvents.id))
    .where(and(
      eq(expenseEvents.workspaceId, context.workspaceId),
      eq(expenseEvents.sourceType, sourceType),
      inArray(expenseEvents.sourceId, sourceIds),
      eq(sharedExpenseSplits.settlementStatus, "settled"),
    ));
}
