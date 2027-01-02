import assert from "node:assert/strict";
import test from "node:test";

import type { DbExecutor } from "../../src/db";
import { buildManualMonthlyAllocations } from "../../src/features/expenses/allocation-core";
import { ClassificationInputError } from "../../src/features/expenses/classifications";
import {
  assertReviewAllocationAllowed,
  reviewAllocationSchema,
  saveReviewDecision,
  type ReviewDecisionOperations,
} from "../../src/features/expenses/review-decision";

const context = { workspaceId: "workspace-1", userId: "user-1", memberId: "member-1", baseCurrency: "ILS", workspaceName: "Home" };
const transactionId = "11111111-1111-4111-8111-111111111111";

type Write = { kind: string; detail?: unknown };

function createFakeDatabase() {
  const committed: Write[] = [];
  let transactionCount = 0;
  const db = {
    async transaction<T>(callback: (tx: { staged: Write[] }) => Promise<T>) {
      transactionCount += 1;
      const tx = { staged: [] as Write[] };
      const result = await callback(tx);
      committed.push(...tx.staged);
      return result;
    },
  };
  return { db: db as unknown as DbExecutor, committed, transactionCount: () => transactionCount };
}

function stagedWrites(executor: DbExecutor) {
  return (executor as unknown as { staged?: Write[] }).staged;
}

function createOperations(chargeAmount: string): ReviewDecisionOperations {
  return {
    async classify(_context, input, executor) {
      stagedWrites(executor)?.push({ kind: "classification", detail: input.classificationType });
      return { transactionId: input.transactionId, updatedCount: 1, createdRule: false, undoBatchId: "batch-1" };
    },
    async allocate(_context, input, executor) {
      const rows = buildManualMonthlyAllocations({ amount: chargeAmount, rows: input.allocations ?? [] });
      stagedWrites(executor)?.push({ kind: "allocation", detail: rows.map((row) => row.allocatedAmount) });
    },
    async snapshotAllocation() {
      return { reportingMode: "payment_date", rows: [] };
    },
    async recordSnapshot(executor, _context, input) {
      stagedWrites(executor)?.push({ kind: "snapshot", detail: input.batchId });
    },
  };
}

const manualSplit = (amounts: string[]) => ({
  reportingMode: "allocated_period" as const,
  allocationStrategy: "manual_split" as const,
  allocations: amounts.map((allocatedAmount, index) => ({ reportMonth: `2026-${String(index + 8).padStart(2, "0")}`, allocatedAmount })),
});

test("a split that does not add up leaves no classification saved", async () => {
  const { db, committed } = createFakeDatabase();
  await assert.rejects(
    saveReviewDecision(context, {
      transactionId,
      classificationType: "shared",
      allocation: manualSplit(["33.33", "33.33", "33.33"]),
    }, db, createOperations("100.00")),
    (error) => error instanceof ClassificationInputError && /add up/.test(error.message),
  );
  assert.deepEqual(committed, []);
});

test("the category and the split are saved together in one transaction", async () => {
  const { db, committed, transactionCount } = createFakeDatabase();
  const result = await saveReviewDecision(context, {
    transactionId,
    classificationType: "shared",
    allocation: manualSplit(["33.34", "33.33", "33.33"]),
  }, db, createOperations("100.00"));

  assert.equal(result.undoBatchId, "batch-1");
  assert.equal(transactionCount(), 1);
  assert.deepEqual(committed.map((write) => write.kind), ["classification", "allocation", "snapshot"]);
});

test("a save without a split keeps the existing classification path", async () => {
  const { db, committed, transactionCount } = createFakeDatabase();
  await saveReviewDecision(context, { transactionId, classificationType: "ignore" }, db, createOperations("100.00"));
  assert.equal(transactionCount(), 0);
  assert.deepEqual(committed, []);
});

test("spreading is refused for transfers, ignored charges, and matching-transaction saves", () => {
  const spread = { reportingMode: "allocated_period" as const, coverageStartDate: "2026-08-01", coverageEndDate: "2026-09-30" };
  assert.throws(() => assertReviewAllocationAllowed({ classificationType: "transfer", allocation: spread }), ClassificationInputError);
  assert.throws(() => assertReviewAllocationAllowed({ classificationType: "ignore", allocation: spread }), ClassificationInputError);
  assert.throws(
    () => assertReviewAllocationAllowed({ classificationType: "shared", additionalTransactionIds: [transactionId], allocation: spread }),
    ClassificationInputError,
  );
  assert.doesNotThrow(() => assertReviewAllocationAllowed({
    classificationType: "shared",
    additionalTransactionIds: [transactionId],
    allocation: { reportingMode: "payment_date" },
  }));
});

test("the request schema requires months for a spread", () => {
  assert.equal(reviewAllocationSchema.safeParse({ reportingMode: "payment_date" }).success, true);
  assert.equal(reviewAllocationSchema.safeParse({ reportingMode: "allocated_period", allocationStrategy: "equal_split" }).success, false);
  assert.equal(reviewAllocationSchema.safeParse({ reportingMode: "allocated_period", allocationStrategy: "manual_split", allocations: [] }).success, false);
  assert.equal(reviewAllocationSchema.safeParse({
    reportingMode: "allocated_period",
    allocationStrategy: "equal_split",
    coverageStartDate: "2026-08-01",
    coverageEndDate: "2026-09-30",
  }).success, true);
});
