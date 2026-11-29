import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout } from "node:timers/promises";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "@/db/schema";
import { reconcilePendingFxForWorkspace } from "@/features/currency/backfill-imported-fx";
import {
  drainWorkspaceRepairPage,
  enqueueWorkspaceRepairs,
} from "@/features/currency/workspace-repair-queue";
import { upsertTransactionClassification } from "@/features/expenses/classifications";
import { getMonthlyReport } from "@/features/reporting/monthly-report";

test(
  "a worker waiting on a human classification values the transaction before completing its job",
  {
    skip: !process.env.TEST_DATABASE_URL,
  },
  async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const db = drizzle(pool, { schema });
    const workspaceId = randomUUID();
    const userId = randomUUID();
    const memberId = randomUUID();
    const transactionId = randomUUID();
    const rateId = randomUUID();
    const context = {
      workspaceId,
      userId,
      memberId,
      baseCurrency: "ILS",
      fxPolicy: "previous-month-v1" as const,
    };
    const key = { baseCurrency: "USD", quoteCurrency: "ILS", yearMonth: "2075-01-01" };
    let drain: Promise<{ claimed: number; completed: number }> | undefined;
    try {
      await db.transaction(async (tx) => {
        await tx
          .insert(schema.workspaces)
          .values({
            id: workspaceId,
            name: "FX classification race",
            baseCurrency: "ILS",
            fxPolicy: context.fxPolicy,
          });
        await tx
          .insert(schema.users)
          .values({ id: userId, displayName: "Owner", email: userId + "@example.test" });
        await tx
          .insert(schema.workspaceMembers)
          .values({ id: memberId, workspaceId, userId, role: "owner" });
        const [account] = await tx
          .insert(schema.financialAccounts)
          .values({ workspaceId, accountType: "bank", displayName: "Checking" })
          .returning();
        const [batch] = await tx
          .insert(schema.imports)
          .values({
            workspaceId,
            uploadedByUserId: userId,
            type: "bank",
            fileKind: "csv",
            originalFilename: "dinner.csv",
            storagePath: "test",
            fileChecksum: randomUUID(),
            importStatus: "completed",
          })
          .returning();
        await tx.insert(schema.transactions).values({
          id: transactionId,
          workspaceId,
          accountId: account.id,
          importId: batch.id,
          transactionDate: "2075-02-15",
          description: "Dinner",
          originalCurrency: "USD",
          originalAmount: "10",
          settlementCurrency: "USD",
          settlementAmount: "10",
          workspaceCurrency: "ILS",
          valuationPolicy: context.fxPolicy,
          valuationState: "pending",
          referenceMonth: key.yearMonth,
          normalizedAmount: "0",
          normalizationRate: "0",
          normalizationRateSource: "missing-monthly-rate",
          direction: "debit",
          dedupeHash: "v2:" + randomUUID(),
        });
        await tx
          .insert(schema.exchangeRateMonthly)
          .values({
            ...key,
            id: rateId,
            averageRate: "3.1",
            sourceName: "boi-monthly-v1:" + rateId,
          });
      });

      // Hold the classifier's real FK lock until PostgreSQL confirms the household worker is waiting.
      await db.transaction(async (classifier) => {
        await upsertTransactionClassification(
          context,
          { transactionId, classificationType: "personal", personalOwnerMemberId: memberId },
          classifier,
        );
        drain = db.transaction(async (queue) => {
          await enqueueWorkspaceRepairs(queue, key);
          // Keep the isolated job first and invisible to workers in parallel tests until completion.
          await queue.execute(
            sql`update app.fx_workspace_repairs set available_at='-infinity' where workspace_id=${workspaceId}`,
          );
          return drainWorkspaceRepairPage(queue, (household, rate, cursor) => {
            assert.equal(household.workspaceId, workspaceId);
            return db.transaction(async (worker) => {
              await worker.execute(
                sql`select set_config('application_name', ${workspaceId}, true)`,
              );
              return reconcilePendingFxForWorkspace(household, worker, rate, cursor);
            });
          });
        });
        const deadline = Date.now() + 10_000;
        for (;;) {
          const blocked = await classifier.execute(sql`select 1 from pg_stat_activity
          where application_name=${workspaceId} and pg_backend_pid()=any(pg_blocking_pids(pid))`);
          if (blocked.rowCount) break;
          assert.ok(
            Date.now() < deadline,
            "worker must wait for the open classification transaction",
          );
          await classifier.execute(sql`select pg_stat_clear_snapshot()`);
          await setTimeout(10);
        }
      });
      assert.deepEqual(await drain, { claimed: 1, completed: 1 });

      const [transaction] = await db
        .select()
        .from(schema.transactions)
        .where(eq(schema.transactions.id, transactionId));
      assert.equal(transaction.valuationState, "converted");
      assert.equal(transaction.exchangeRateId, rateId);
      const [classification] = await db
        .select()
        .from(schema.transactionClassifications)
        .where(eq(schema.transactionClassifications.transactionId, transactionId));
      assert.equal(classification.decidedBy, "user");
      assert.equal(classification.personalOwnerMemberId, memberId);
      const events = await db
        .select()
        .from(schema.expenseEvents)
        .where(eq(schema.expenseEvents.sourceId, transactionId));
      assert.equal(events.length, 1);
      assert.equal(events[0].totalAmount, "31.000000");
      assert.equal(events[0].personalOwnerMemberId, memberId);
      const report = await getMonthlyReport(context, { month: "2075-02-01" }, db);
      assert.equal(report.summary.expenseTotal, 31);
      assert.deepEqual(report.completeness.pendingFx, []);
      const audits = await db
        .select()
        .from(schema.fxHistoryAudit)
        .where(eq(schema.fxHistoryAudit.sourceId, transactionId));
      assert.equal(audits.length, 1);
      assert.equal(audits[0].reason, "repair");
      assert.equal(
        (
          await db.execute(
            sql`select 1 from app.fx_workspace_repairs where workspace_id=${workspaceId}`,
          )
        ).rowCount,
        0,
      );
    } finally {
      await drain?.catch(() => {});
      try {
        await db.transaction(async (tx) => {
          await tx.execute(
            sql`delete from expense_allocations where expense_event_id in (select id from expense_events where workspace_id=${workspaceId})`,
          );
          await tx
            .delete(schema.expenseEvents)
            .where(eq(schema.expenseEvents.workspaceId, workspaceId));
          await tx
            .delete(schema.fxHistoryAudit)
            .where(eq(schema.fxHistoryAudit.workspaceId, workspaceId));
          await tx
            .delete(schema.transactionClassifications)
            .where(eq(schema.transactionClassifications.transactionId, transactionId));
          await tx
            .delete(schema.classificationDecisionBatches)
            .where(eq(schema.classificationDecisionBatches.workspaceId, workspaceId));
          await tx
            .delete(schema.transactions)
            .where(eq(schema.transactions.workspaceId, workspaceId));
          await tx.delete(schema.imports).where(eq(schema.imports.workspaceId, workspaceId));
          await tx
            .delete(schema.financialAccounts)
            .where(eq(schema.financialAccounts.workspaceId, workspaceId));
          await tx
            .delete(schema.workspaceMembers)
            .where(eq(schema.workspaceMembers.workspaceId, workspaceId));
          await tx.delete(schema.workspaces).where(eq(schema.workspaces.id, workspaceId));
          await tx.delete(schema.users).where(eq(schema.users.id, userId));
          await tx
            .delete(schema.exchangeRateMonthly)
            .where(eq(schema.exchangeRateMonthly.id, rateId));
        });
      } finally {
        await pool.end();
      }
    }
  },
);
