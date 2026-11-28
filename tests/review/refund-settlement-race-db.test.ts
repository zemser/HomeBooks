import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout } from "node:timers/promises";
import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import { linkRefund } from "@/features/currency/refunds";
import { upsertTransactionClassification } from "@/features/expenses/classifications";
import { upsertSharedSettlement } from "@/features/shared-settlements/service";

test("a fixed split waiting for refund linking validates against the committed refund amount", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  const workspaceId = randomUUID();
  const userIds = [randomUUID(), randomUUID()];
  const memberIds = [randomUUID(), randomUUID()];
  const context = {
    workspaceId, userId: userIds[0], memberId: memberIds[0], baseCurrency: "ILS",
    fxPolicy: "previous-month-v1" as const,
  };
  let settlement: Promise<unknown> | undefined;
  try {
    const { purchase, credit, event } = await db.transaction(async tx => {
      await tx.insert(schema.workspaces).values({ id: workspaceId, name: "Refund race", baseCurrency: "ILS", fxPolicy: context.fxPolicy });
      await tx.insert(schema.users).values(userIds.map(id => ({ id, displayName: id, email: id + "@example.test" })));
      await tx.insert(schema.workspaceMembers).values(memberIds.map((id, i) => ({ id, userId: userIds[i], workspaceId, role: "member" })));
      const [account] = await tx.insert(schema.financialAccounts).values({
        workspaceId, accountType: "bank", displayName: "Checking",
      }).returning();
      const [file] = await tx.insert(schema.imports).values({
        workspaceId, uploadedByUserId: context.userId, type: "bank", fileKind: "csv", originalFilename: "refund.csv",
        storagePath: "test", fileChecksum: randomUUID(), importStatus: "completed",
      }).returning();
      const common = {
        workspaceId, importId: file.id, accountId: account.id, description: "Dinner", originalAmount: "25",
        originalCurrency: "USD", settlementCurrency: "USD", settlementAmount: "25", workspaceCurrency: "ILS",
        valuationPolicy: context.fxPolicy, valuationState: "converted" as const, normalizedAmount: "100",
        normalizationRate: "4", normalizationRateSource: "exchange-rate-monthly:fixture",
      };
      const [purchase, credit] = await tx.insert(schema.transactions).values([
        { ...common, dedupeHash: randomUUID(), transactionDate: "2026-02-10", direction: "debit" },
        { ...common, dedupeHash: randomUUID(), transactionDate: "2026-02-20", direction: "credit" },
      ]).returning();
      await upsertTransactionClassification(context, {
        transactionId: credit.id, classificationType: "shared", paidByMemberId: memberIds[0], splitForSettlement: true,
      }, tx);
      const [event] = await tx.select().from(schema.expenseEvents).where(eq(schema.expenseEvents.sourceId, credit.id));
      assert.equal(event.totalAmount, "100.000000");
      return { purchase, credit, event };
    });

    await db.transaction(async refund => {
      await linkRefund(refund, context, credit.id, purchase.id);
      settlement = db.transaction(async writer => {
        await writer.execute(sql`select set_config('application_name', ${workspaceId}, true)`);
        await upsertSharedSettlement(context, {
          expenseEventId: event.id, payerMemberId: memberIds[0], splitMode: "fixed",
          splitDefinition: { shares: memberIds.map(memberId => ({ memberId, amount: "50" })) },
          settlementStatus: "settled",
        }, writer);
      });
      settlement.catch(() => {});
      const deadline = Date.now() + 10_000;
      for (;;) {
        await refund.execute(sql`select pg_stat_clear_snapshot()`);
        const waiting = await refund.execute(sql`select 1 from pg_stat_activity
          where application_name=${workspaceId} and pg_backend_pid()=any(pg_blocking_pids(pid))`);
        if (waiting.rowCount) break;
        assert.ok(Date.now() < deadline, "settlement must wait for the uncommitted refund");
        await setTimeout(10);
      }
    });
    await assert.rejects(settlement!, /fixed split amounts must add up/i);
    const [updated] = await db.select().from(schema.expenseEvents).where(eq(schema.expenseEvents.id, event.id));
    assert.equal(updated.totalAmount, "-100.000000");
    const splits = await db.select().from(schema.sharedExpenseSplits).where(eq(schema.sharedExpenseSplits.expenseEventId, event.id));
    assert.equal(splits.length, 0);
  } finally {
    await settlement?.catch(() => {});
    try {
      await db.transaction(async tx => {
        const events = tx.select({ id: schema.expenseEvents.id }).from(schema.expenseEvents).where(eq(schema.expenseEvents.workspaceId, workspaceId));
        const sources = tx.select({ id: schema.transactions.id }).from(schema.transactions).where(eq(schema.transactions.workspaceId, workspaceId));
        await tx.delete(schema.sharedExpenseSplits).where(inArray(schema.sharedExpenseSplits.expenseEventId, events));
        await tx.delete(schema.expenseAllocations).where(inArray(schema.expenseAllocations.expenseEventId, events));
        await tx.delete(schema.expenseEvents).where(eq(schema.expenseEvents.workspaceId, workspaceId));
        await tx.delete(schema.transactionClassifications).where(inArray(schema.transactionClassifications.transactionId, sources));
        await tx.delete(schema.classificationDecisionBatches).where(eq(schema.classificationDecisionBatches.workspaceId, workspaceId));
        await tx.delete(schema.transactions).where(eq(schema.transactions.workspaceId, workspaceId));
        await tx.delete(schema.imports).where(eq(schema.imports.workspaceId, workspaceId));
        await tx.delete(schema.financialAccounts).where(eq(schema.financialAccounts.workspaceId, workspaceId));
        await tx.delete(schema.workspaceMembers).where(eq(schema.workspaceMembers.workspaceId, workspaceId));
        await tx.delete(schema.workspaces).where(eq(schema.workspaces.id, workspaceId));
        await tx.delete(schema.users).where(inArray(schema.users.id, userIds));
      });
    } finally {
      await pool.end();
    }
  }
});
