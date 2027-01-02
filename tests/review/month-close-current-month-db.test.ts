import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { mock } from "node:test";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../../src/db/schema";
import { getMcpCompleteness } from "../../src/features/mcp/completeness";
import { getMonthlyReport } from "../../src/features/reporting/monthly-report";

type TestDb = ReturnType<typeof drizzle<typeof schema>>;
type TestTx = Parameters<Parameters<TestDb["transaction"]>[0]>[0];

async function seedCardQuietInNovember(tx: TestTx) {
  const [workspace] = await tx.insert(schema.workspaces).values({ name: "Current month test", baseCurrency: "ILS" }).returning();
  const [user] = await tx.insert(schema.users).values({ displayName: "Member", email: `${randomUUID()}@example.test` }).returning();
  const [member] = await tx.insert(schema.workspaceMembers).values({ workspaceId: workspace.id, userId: user.id, role: "owner" }).returning();
  const [card] = await tx.insert(schema.financialAccounts).values({ workspaceId: workspace.id, accountType: "credit_card", displayName: "Card" }).returning();
  const [batch] = await tx.insert(schema.imports).values({ workspaceId: workspace.id, uploadedByUserId: user.id, type: "bank", fileKind: "csv", originalFilename: "card.csv", storagePath: "test", fileChecksum: randomUUID(), importStatus: "completed" }).returning();
  await tx.insert(schema.transactions).values({ workspaceId: workspace.id, accountId: card.id, importId: batch.id, transactionDate: "2026-10-15", description: "October purchase", originalCurrency: "ILS", originalAmount: "50", workspaceCurrency: "ILS", normalizedAmount: "50", direction: "debit", dedupeHash: randomUUID() });
  return { workspaceId: workspace.id, userId: user.id, memberId: member.id, baseCurrency: "ILS" };
}

test("MCP and Home agree on due vs waiting when the server's local month differs from UTC", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const originalTimeZone = process.env.TZ;
  process.env.TZ = "Pacific/Kiritimati";
  const instant = new Date("2026-11-30T12:00:00.000Z");
  assert.equal(instant.getMonth(), 11, "the server-local month must already be December");
  mock.timers.enable({ apis: ["Date"], now: instant });
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  const rollback = new Error("rollback current-month fixtures");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      const context = await seedCardQuietInNovember(tx);

      const home = await getMonthlyReport(context, { month: "2026-11", mode: "payment_date" }, tx);
      const mcp = await getMcpCompleteness(context, tx, {}, new Date());

      assert.equal(mcp.month, "2026-11");
      assert.equal(mcp.isCurrentMonth, true);
      assert.deepEqual(home.completeness.expectedAccounts?.map((line) => line.status), ["due"]);
      assert.equal(home.completeness.dueAccountCount, 1);
      assert.equal(home.completeness.waitingAccountCount, 0);
      assert.deepEqual(mcp.expectedAccounts.map((line) => line.status), ["due"]);
      throw rollback;
    }), (error) => error === rollback);
  } finally {
    mock.timers.reset();
    if (originalTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimeZone;
    await pool.end();
  }
});

test("get_completeness classifies due vs waiting from the injected today, not the clock", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  const rollback = new Error("rollback injected-today fixtures");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      const context = await seedCardQuietInNovember(tx);

      const duringNovember = await getMcpCompleteness(context, tx, { month: "2026-11" }, new Date("2026-11-20T12:00:00.000Z"));
      const afterNovember = await getMcpCompleteness(context, tx, { month: "2026-11" }, new Date("2026-12-05T12:00:00.000Z"));

      assert.equal(duringNovember.isCurrentMonth, true);
      assert.deepEqual(duringNovember.expectedAccounts.map((line) => line.status), ["due"]);
      assert.equal(afterNovember.isCurrentMonth, false);
      assert.deepEqual(afterNovember.expectedAccounts.map((line) => line.status), ["waiting"]);

      await tx.insert(schema.manualEntries).values({
        workspaceId: context.workspaceId,
        sourceType: "one_time_manual",
        title: "November bill",
        eventKind: "expense",
        classificationType: "shared",
        originalAmount: "25",
        originalCurrency: "ILS",
        workspaceCurrency: "ILS",
        normalizedAmount: "25",
        eventDate: "2026-11-10",
      });
      const novemberWithActivity = await getMcpCompleteness(context, tx, { month: "2026-11" }, new Date("2026-11-20T12:00:00.000Z"));
      assert.equal(novemberWithActivity.report.status, "in_progress");
      assert.deepEqual(novemberWithActivity.expectedAccounts.map((line) => line.status), ["due"]);
      throw rollback;
    }), (error) => error === rollback);
  } finally {
    await pool.end();
  }
});
