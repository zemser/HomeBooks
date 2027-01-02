import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../../src/db/schema";
import { updateTransactionAllocation } from "../../src/features/expenses/allocation";
import { getWorkspaceHomeReportingSnapshot } from "../../src/features/home/service";
import { syncTransactionExpenseEvents } from "../../src/features/reporting/expense-events";
import { getMonthlyReport } from "../../src/features/reporting/monthly-report";

test("Home and Reports count an unsplit charge in its payment month and a split charge in each covered month", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  const rollback = new Error("rollback service-month fixtures");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      const [workspace] = await tx.insert(schema.workspaces).values({ name: "Service month test", baseCurrency: "ILS" }).returning();
      const [user] = await tx.insert(schema.users).values({ displayName: "Member", email: `${randomUUID()}@example.test` }).returning();
      const [member] = await tx.insert(schema.workspaceMembers).values({ workspaceId: workspace.id, userId: user.id, role: "owner" }).returning();
      const context = { workspaceId: workspace.id, userId: user.id, memberId: member.id, baseCurrency: "ILS", workspaceName: workspace.name };
      const [account] = await tx.insert(schema.financialAccounts).values({ workspaceId: workspace.id, accountType: "credit_card", displayName: "Card" }).returning();
      const [batch] = await tx.insert(schema.imports).values({ workspaceId: workspace.id, uploadedByUserId: user.id, type: "bank", fileKind: "csv", originalFilename: "card.csv", storagePath: "test", fileChecksum: randomUUID(), importStatus: "completed" }).returning();
      const charge = async (transactionDate: string, description: string, amount: string) => {
        const [row] = await tx.insert(schema.transactions).values({ workspaceId: workspace.id, accountId: account.id, importId: batch.id, transactionDate, description, originalCurrency: "ILS", originalAmount: amount, workspaceCurrency: "ILS", normalizedAmount: amount, direction: "debit", dedupeHash: randomUUID() }).returning();
        await tx.insert(schema.transactionClassifications).values({ transactionId: row.id, classificationType: "shared", category: "Utilities", decidedBy: "user" });
        return row.id;
      };
      const unsplitId = await charge("2026-09-22", "Unsplit bill", "899.40");
      const splitId = await charge("2026-10-04", "Two-month bill", "866.67");
      await syncTransactionExpenseEvents(context, [unsplitId, splitId], tx);
      await updateTransactionAllocation(context, {
        transactionId: splitId, reportingMode: "allocated_period", allocationStrategy: "equal_split",
        coverageStartDate: "2026-08-01", coverageEndDate: "2026-09-30",
      }, tx);

      const expenseByMonth = async (month: string) => (await getMonthlyReport(context, { month }, tx)).summary.expenseTotal;
      assert.equal(await expenseByMonth("2026-08"), 433.335);
      assert.equal(await expenseByMonth("2026-09"), 1332.735);
      assert.equal(await expenseByMonth("2026-10"), 0);

      const september = await getMonthlyReport(context, { month: "2026-09" }, tx);
      assert.equal(september.summary.reportingMode, "allocated_period");
      const splitRow = september.lineItems.find((item) => item.sourceRecordId === splitId);
      assert.equal(splitRow?.eventDate, "2026-09-01");
      assert.equal(splitRow?.sourceEventDate, "2026-10-04");
      assert.notEqual(splitRow?.id, splitId);

      const byPaymentDate = await getMonthlyReport(context, { month: "2026-10", mode: "payment_date" }, tx);
      assert.equal(byPaymentDate.summary.expenseTotal, 866.67);

      const home = await getWorkspaceHomeReportingSnapshot(context, { month: "2026-09" }, tx);
      assert.equal(home.reportingMode, "allocated_period");
      assert.equal(home.monthSummary?.expenseTotal, 1332.735);
      throw rollback;
    }), (error) => error === rollback);
  } finally { await pool.end(); }
});
