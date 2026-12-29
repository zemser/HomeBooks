import { z } from "zod";

import type { DbExecutor } from "@/db";
import { updateTransactionAllocation } from "@/features/expenses/allocation";
import {
  listBatchAllocationSnapshots,
  recordAllocationSnapshot,
  restoreAllocationSnapshots,
  snapshotTransactionAllocation,
} from "@/features/expenses/allocation-snapshots";
import {
  ClassificationInputError,
  undoClassificationDecision,
  upsertTransactionClassification,
} from "@/features/expenses/classifications";
import type { ClassificationType } from "@/features/expenses/constants";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export const reviewAllocationSchema = z
  .object({
    reportingMode: z.enum(["payment_date", "allocated_period"]),
    allocationStrategy: z.enum(["equal_split", "manual_split"]).optional().nullable(),
    coverageStartDate: z.string().trim().optional().nullable(),
    coverageEndDate: z.string().trim().optional().nullable(),
    allocations: z
      .array(z.object({ reportMonth: z.string().trim().min(1), allocatedAmount: z.string().trim().min(1) }))
      .max(36)
      .optional()
      .nullable(),
  })
  .superRefine((value, context) => {
    if (value.reportingMode !== "allocated_period") {
      return;
    }
    if (value.allocationStrategy === "manual_split") {
      if (!value.allocations?.length) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: "Enter an amount for each month." });
      }
      return;
    }
    if (!value.coverageStartDate || !value.coverageEndDate) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Choose the first and last month this charge covers." });
    }
  });

export type ReviewAllocationInput = z.infer<typeof reviewAllocationSchema>;

type ClassificationInput = Parameters<typeof upsertTransactionClassification>[1];

export type ReviewDecisionInput = ClassificationInput & {
  allocation?: ReviewAllocationInput | null;
};

type ClassificationResult = Awaited<ReturnType<typeof upsertTransactionClassification>>;

export type ReviewDecisionOperations = {
  classify: (context: CurrentWorkspaceContext, input: ClassificationInput, db: DbExecutor) => Promise<ClassificationResult>;
  allocate: (
    context: CurrentWorkspaceContext,
    input: ReviewAllocationInput & { transactionId: string },
    db: DbExecutor,
  ) => Promise<unknown>;
  snapshotAllocation: typeof snapshotTransactionAllocation;
  recordSnapshot: typeof recordAllocationSnapshot;
};

const defaultOperations: ReviewDecisionOperations = {
  classify: upsertTransactionClassification,
  allocate: updateTransactionAllocation,
  snapshotAllocation: snapshotTransactionAllocation,
  recordSnapshot: recordAllocationSnapshot,
};

export function assertReviewAllocationAllowed(input: {
  classificationType: ClassificationType;
  additionalTransactionIds?: string[];
  allocation: ReviewAllocationInput;
}) {
  if (input.classificationType === "transfer" || input.classificationType === "ignore") {
    throw new ClassificationInputError("Transfer and Ignore charges do not count in any month, so they cannot be spread.");
  }
  if (input.allocation.reportingMode === "allocated_period" && (input.additionalTransactionIds?.length ?? 0) > 0) {
    throw new ClassificationInputError("Spread one charge at a time. Turn off applying this to matching transactions.");
  }
}

export async function saveReviewDecision(
  context: CurrentWorkspaceContext,
  input: ReviewDecisionInput,
  db: DbExecutor,
  operations: ReviewDecisionOperations = defaultOperations,
) {
  const { allocation, ...classificationInput } = input;

  if (!allocation) {
    return operations.classify(context, classificationInput, db);
  }

  assertReviewAllocationAllowed({ ...classificationInput, allocation });

  return db.transaction(async (tx) => {
    const previousAllocation = await operations.snapshotAllocation(context, input.transactionId, tx);
    const result = await operations.classify(context, classificationInput, tx);

    try {
      await operations.allocate(context, { ...allocation, transactionId: input.transactionId }, tx);
    } catch (error) {
      throw new ClassificationInputError(
        error instanceof Error ? error.message : "Could not spread this charge.",
        { cause: error },
      );
    }

    await operations.recordSnapshot(tx, context, {
      batchId: result.undoBatchId,
      transactionId: input.transactionId,
      snapshot: previousAllocation,
    });
    return result;
  });
}

export async function undoReviewDecision(
  context: CurrentWorkspaceContext,
  batchId: string,
  db: DbExecutor,
) {
  return db.transaction(async (tx) => {
    const snapshots = await listBatchAllocationSnapshots(tx, context, batchId);
    const result = await undoClassificationDecision(context, batchId, tx);
    await restoreAllocationSnapshots(tx, context, snapshots);
    return result;
  });
}
