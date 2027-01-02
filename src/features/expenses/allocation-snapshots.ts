import { and, eq, inArray } from "drizzle-orm";

import type { DbExecutor } from "@/db";
import {
  classificationDecisionBatches,
  expenseAllocations,
  expenseEvents,
  transactions,
} from "@/db/schema";
import { listTransactionAllocationStates } from "@/features/expenses/allocation";
import {
  buildSingleMonthAllocation,
  rebuildStoredAllocations,
  type ReportingMode,
  type StoredAllocationRow,
} from "@/features/expenses/allocation-core";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export type TransactionAllocationSnapshot = {
  reportingMode: ReportingMode;
  rows: StoredAllocationRow[];
} | null;

export async function snapshotTransactionAllocation(
  context: CurrentWorkspaceContext,
  transactionId: string,
  db: DbExecutor,
): Promise<TransactionAllocationSnapshot> {
  const state = (await listTransactionAllocationStates(context, [transactionId], db)).get(transactionId);

  if (!state) {
    return null;
  }

  return {
    reportingMode: state.reportingMode,
    rows: state.allocations.map((allocation) => ({
      allocationMethod: allocation.allocationMethod,
      coverageStartDate: state.coverageStartDate,
      coverageEndDate: state.coverageEndDate,
      reportMonth: allocation.reportMonth,
      allocatedAmount: allocation.allocatedAmount,
    })),
  };
}

export async function recordAllocationSnapshot(
  db: DbExecutor,
  context: CurrentWorkspaceContext,
  input: { batchId: string; transactionId: string; snapshot: TransactionAllocationSnapshot },
) {
  const [batch] = await db
    .select({ previousClassifications: classificationDecisionBatches.previousClassifications })
    .from(classificationDecisionBatches)
    .where(
      and(
        eq(classificationDecisionBatches.id, input.batchId),
        eq(classificationDecisionBatches.workspaceId, context.workspaceId),
      ),
    )
    .limit(1);

  if (!batch) {
    throw new Error("The classification decision for this save was not found.");
  }

  await db
    .update(classificationDecisionBatches)
    .set({
      previousClassifications: batch.previousClassifications.map((entry) =>
        entry.transactionId === input.transactionId
          ? { ...entry, allocation: input.snapshot }
          : entry,
      ),
    })
    .where(eq(classificationDecisionBatches.id, input.batchId));
}

export async function listBatchAllocationSnapshots(
  db: DbExecutor,
  context: CurrentWorkspaceContext,
  batchId: string,
) {
  const [batch] = await db
    .select({ previousClassifications: classificationDecisionBatches.previousClassifications })
    .from(classificationDecisionBatches)
    .where(
      and(
        eq(classificationDecisionBatches.id, batchId),
        eq(classificationDecisionBatches.workspaceId, context.workspaceId),
      ),
    )
    .limit(1);

  return (batch?.previousClassifications ?? []).flatMap((entry) =>
    entry.allocation ? [{ transactionId: entry.transactionId, snapshot: entry.allocation }] : [],
  );
}

export async function restoreAllocationSnapshots(
  db: DbExecutor,
  context: CurrentWorkspaceContext,
  snapshots: Array<{ transactionId: string; snapshot: NonNullable<TransactionAllocationSnapshot> }>,
) {
  if (snapshots.length === 0) {
    return;
  }

  const events = await db
    .select({
      id: expenseEvents.id,
      sourceId: expenseEvents.sourceId,
      totalAmount: expenseEvents.totalAmount,
      transactionDate: transactions.transactionDate,
    })
    .from(expenseEvents)
    .innerJoin(transactions, eq(transactions.id, expenseEvents.sourceId))
    .where(
      and(
        eq(expenseEvents.workspaceId, context.workspaceId),
        eq(expenseEvents.sourceType, "transaction"),
        inArray(expenseEvents.sourceId, snapshots.map((entry) => entry.transactionId)),
      ),
    );
  const eventBySourceId = new Map(events.map((event) => [event.sourceId, event]));

  for (const { transactionId, snapshot } of snapshots) {
    const event = eventBySourceId.get(transactionId);

    if (!event) {
      continue;
    }

    const allocations = snapshot.reportingMode === "allocated_period"
      ? rebuildStoredAllocations({
          amount: event.totalAmount,
          sourceDate: event.transactionDate,
          rows: snapshot.rows,
        })
      : buildSingleMonthAllocation({ amount: event.totalAmount, sourceDate: event.transactionDate });

    await db
      .update(expenseEvents)
      .set({ reportingMode: snapshot.reportingMode, updatedAt: new Date() })
      .where(eq(expenseEvents.id, event.id));
    await db.delete(expenseAllocations).where(eq(expenseAllocations.expenseEventId, event.id));
    await db.insert(expenseAllocations).values(
      allocations.map((allocation) => ({
        expenseEventId: event.id,
        reportMonth: allocation.reportMonth,
        allocatedAmount: allocation.allocatedAmount,
        allocationMethod: allocation.allocationMethod,
        coverageStartDate: allocation.coverageStartDate,
        coverageEndDate: allocation.coverageEndDate,
      })),
    );
  }
}
