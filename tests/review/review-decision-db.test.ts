import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import { listTransactionAllocationStates } from "../../src/features/expenses/allocation";
import { getWorkspaceHomeReportingSnapshot } from "../../src/features/home/service";
import { saveReviewDecision, undoReviewDecision } from "../../src/features/expenses/review-decision";

test("Review saves a split with its category in one call and Undo restores the previous split", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  const rollback = new Error("rollback review-decision fixtures");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      const [workspace] = await tx.insert(schema.workspaces).values({ name: "Review split test", baseCurrency: "ILS" }).returning();
      const [user] = await tx.insert(schema.users).values({ displayName: "Member", email: `${randomUUID()}@example.test` }).returning();
      const [member] = await tx.insert(schema.workspaceMembers).values({ workspaceId: workspace.id, userId: user.id, role: "owner" }).returning();
      const context = { workspaceId: workspace.id, userId: user.id, memberId: member.id, baseCurrency: "ILS", workspaceName: workspace.name };
      const [account] = await tx.insert(schema.financialAccounts).values({ workspaceId: workspace.id, accountType: "credit_card", displayName: "Card" }).returning();
      const [batch] = await tx.insert(schema.imports).values({ workspaceId: workspace.id, uploadedByUserId: user.id, type: "bank", fileKind: "csv", originalFilename: "card.csv", storagePath: "test", fileChecksum: randomUUID(), importStatus: "completed" }).returning();
      const [charge] = await tx.insert(schema.transactions).values({ workspaceId: workspace.id, accountId: account.id, importId: batch.id, transactionDate: "2026-10-04", description: "Two-month bill", originalCurrency: "ILS", originalAmount: "866.67", workspaceCurrency: "ILS", normalizedAmount: "866.67", direction: "debit", dedupeHash: randomUUID() }).returning();
      const shared = { transactionId: charge.id, classificationType: "shared" as const, paidByMemberId: member.id };
      const allocationState = async () => (await listTransactionAllocationStates(context, [charge.id], tx)).get(charge.id);
      const classificationType = async () => (await tx.select().from(schema.transactionClassifications).where(eq(schema.transactionClassifications.transactionId, charge.id)))[0]?.classificationType;

      const first = await saveReviewDecision(context, { ...shared, allocation: {
        reportingMode: "allocated_period", allocationStrategy: "equal_split", coverageStartDate: "2026-08-01", coverageEndDate: "2026-09-30",
      } }, tx);
      const spread = await allocationState();
      assert.equal(spread?.reportingMode, "allocated_period");
      assert.deepEqual(spread?.allocations.map((row) => [row.reportMonth, row.allocatedAmount]), [["2026-08-01", "433.335000"], ["2026-09-01", "433.335000"]]);
      const august = await getWorkspaceHomeReportingSnapshot(context, { month: "2026-08" }, tx);
      assert.equal(august.monthSummary?.expenseTotal, 433.335);

      await assert.rejects(saveReviewDecision(context, {
        transactionId: charge.id, classificationType: "personal", personalOwnerMemberId: member.id, allocation: {
          reportingMode: "allocated_period", allocationStrategy: "manual_split",
          allocations: [{ reportMonth: "2026-08", allocatedAmount: "400" }, { reportMonth: "2026-09", allocatedAmount: "400" }],
        },
      }, tx), /add up/);
      assert.equal(await classificationType(), "shared");
      assert.equal((await allocationState())?.allocations.length, 2);

      const second = await saveReviewDecision(context, { ...shared, allocation: { reportingMode: "payment_date" } }, tx);
      assert.deepEqual((await allocationState())?.allocations.map((row) => row.reportMonth), ["2026-10-01"]);

      await undoReviewDecision(context, second.undoBatchId, tx);
      const restored = await allocationState();
      assert.equal(restored?.reportingMode, "allocated_period");
      assert.deepEqual(restored?.allocations.map((row) => [row.reportMonth, row.allocatedAmount]), [["2026-08-01", "433.335000"], ["2026-09-01", "433.335000"]]);

      await undoReviewDecision(context, first.undoBatchId, tx);
      assert.equal(await classificationType(), undefined);
      assert.equal(await allocationState(), undefined);
      throw rollback;
    }), (error) => error === rollback);
  } finally { await pool.end(); }
});
