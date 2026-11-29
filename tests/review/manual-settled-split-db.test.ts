import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../../src/db/schema";
import { createOneTimeManualEntry, deleteOneTimeManualEntry, updateOneTimeManualEntry } from "../../src/features/manual-entries/service";
import { getSharedSettlementsPageData, upsertSharedSettlement } from "../../src/features/shared-settlements/service";

test("a one-time expense keeps its settled split until explicitly reopened", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  const rollback = new Error("rollback fixture");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      const [workspace] = await tx.insert(schema.workspaces).values({
        name: "One-time split", baseCurrency: "ILS",
      }).returning();
      const users = await tx.insert(schema.users).values(["Alex", "Sam"].map(displayName => ({
        displayName, email: randomUUID() + "@example.test",
      }))).returning();
      const members = await tx.insert(schema.workspaceMembers).values(users.map(user => ({
        workspaceId: workspace.id, userId: user.id, role: "member" as const,
      }))).returning();
      const context = {
        workspaceId: workspace.id, memberId: members[0].id, userId: users[0].id, baseCurrency: "ILS",
      };
      const dinner = {
        title: "Dinner", eventKind: "expense", classificationType: "shared",
        amount: 100, eventDate: "2026-11-20", splitForSettlement: true, payerMemberId: members[0].id,
      } as const;
      const { manualEntryId } = await createOneTimeManualEntry(context, dinner, tx);
      const source = () => tx.query.manualEntries.findFirst({ where: eq(schema.manualEntries.id, manualEntryId) });
      const event = () => tx.query.expenseEvents.findFirst({ where: eq(schema.expenseEvents.sourceId, manualEntryId) });
      const expense = (await event())!;
      const agreement = {
        expenseEventId: expense.id, splitMode: "equal" as const, payerMemberId: members[0].id,
        splitDefinition: { participants: members.map(member => member.id) },
      };
      await upsertSharedSettlement(context, { ...agreement, settlementStatus: "settled" }, tx);
      const split = () => tx.query.sharedExpenseSplits.findFirst({
        where: eq(schema.sharedExpenseSplits.expenseEventId, expense.id),
      });
      const snapshot = async () => ({
        source: await source(), event: await event(), split: await split(),
        allocations: await tx.select().from(schema.expenseAllocations)
          .where(eq(schema.expenseAllocations.expenseEventId, expense.id)).orderBy(schema.expenseAllocations.id),
      });
      const before = await snapshot();
      assert.equal(before.split?.settlementStatus, "settled");
      for (const change of [
        { amount: 120 },
        { payerMemberId: members[1].id },
        { splitForSettlement: false },
        { classificationType: "personal" as const, personalOwnerMemberId: members[0].id, payerMemberId: null, splitForSettlement: false },
        { eventKind: "income" as const, classificationType: "income" as const, receivedByMemberId: members[0].id, payerMemberId: null, splitForSettlement: false },
      ]) {
        await assert.rejects(updateOneTimeManualEntry(context, manualEntryId, { ...dinner, ...change }, tx), /reopen/i);
      }
      await assert.rejects(deleteOneTimeManualEntry(context, manualEntryId, tx), /reopen/i);
      assert.deepEqual(await snapshot(), before);

      await updateOneTimeManualEntry(context, manualEntryId, { ...dinner, title: "Friday dinner" }, tx);
      assert.equal((await event())?.title, "Friday dinner");
      assert.deepEqual(await split(), before.split);
      const shares = async () => (await getSharedSettlementsPageData(context, tx)).trackedExpenses[0]?.shareBreakdown.map(share => Number(share.amount));
      assert.deepEqual(await shares(), [50, 50]);
      const [settled] = (await getSharedSettlementsPageData(context, tx)).trackedExpenses;
      await upsertSharedSettlement(context, { expenseEventId: expense.id, action: "reopen", splitRevision: settled.splitRevision! }, tx);
      const [displayed] = (await getSharedSettlementsPageData(context, tx)).trackedExpenses;
      const observed = {
        totalAmount: displayed.totalAmount, workspaceCurrency: displayed.workspaceCurrency,
        splitRevision: displayed.splitRevision, payerMemberId: displayed.payerMemberId,
      };
      await updateOneTimeManualEntry(context, manualEntryId, { ...dinner, payerMemberId: members[1].id }, tx);
      const afterPayerEdit = await snapshot();
      assert.equal(afterPayerEdit.event?.payerMemberId, members[1].id);
      const [updated] = (await getSharedSettlementsPageData(context, tx)).trackedExpenses;
      assert.equal(updated.splitRevision, observed.splitRevision);
      await assert.rejects(upsertSharedSettlement(context, {
        ...agreement, settlementStatus: "settled", observed,
      }, tx), /changed/i);
      assert.deepEqual(await snapshot(), afterPayerEdit);
      await updateOneTimeManualEntry(context, manualEntryId, { ...dinner, amount: 120 }, tx);
      assert.deepEqual(await shares(), [60, 60]);
      await deleteOneTimeManualEntry(context, manualEntryId, tx);
      assert.equal(await source(), undefined);
      assert.equal(await event(), undefined);
      assert.equal(await split(), undefined);
      await assert.rejects(upsertSharedSettlement(context, {
        ...agreement, settlementStatus: "settled", observed,
      }, tx), /no longer available for settlement/i);
      throw rollback;
    }), error => error === rollback);
  } finally {
    await pool.end();
  }
});
