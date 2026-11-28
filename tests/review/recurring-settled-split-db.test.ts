import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../../src/db/schema";
import { createRecurringEntry, createRecurringEntryVersion, deleteRecurringEntry, updateRecurringEntry, updateRecurringEntryVersion } from "../../src/features/recurring/service";
import { currentMonthString, nextMonthString, previousMonthString } from "../../src/features/recurring/utils";
import { getMonthlyReport } from "../../src/features/reporting/monthly-report";
import { getSharedSettlementsPageData, upsertSharedSettlement } from "../../src/features/shared-settlements/service";

test("a recurring edit that would revalue or remove a settled split leaves the agreed shares and report intact", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  const rollback = new Error("rollback fixture");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      const [workspace] = await tx.insert(schema.workspaces).values({
        name: "Settled recurring", baseCurrency: "ILS", fxPolicy: "previous-month-v1",
      }).returning();
      const users = await tx.insert(schema.users).values(["Alex", "Sam"].map(displayName => ({
        displayName, email: randomUUID() + "@example.test",
      }))).returning();
      const members = await tx.insert(schema.workspaceMembers).values(users.map(user => ({
        workspaceId: workspace.id, userId: user.id, role: "member" as const,
      }))).returning();
      const context = {
        workspaceId: workspace.id, memberId: members[0].id, userId: users[0].id,
        baseCurrency: "ILS", fxPolicy: "previous-month-v1" as const,
      };
      const month = currentMonthString();
      // Hide any matching quotes from the normalizer within this rollback-only fixture.
      await tx.update(schema.exchangeRateMonthly).set({
        sourceName: sql`'test-hidden-' || ${schema.exchangeRateMonthly.id}`,
      }).where(and(
        eq(schema.exchangeRateMonthly.baseCurrency, "CAD"),
        eq(schema.exchangeRateMonthly.quoteCurrency, "ILS"),
        eq(schema.exchangeRateMonthly.yearMonth, previousMonthString(month)),
      ));
      const rule = {
        title: "Rent", eventKind: "expense", classificationType: "shared",
        splitForSettlement: true, payerMemberId: members[0].id, effectiveStartMonth: month,
        amount: 100, currency: "ILS", normalizationMode: "monthly_average", recurrenceRule: "monthly",
      } as const;
      const entry = await createRecurringEntry(context, rule, tx);
      const version = () => tx.query.recurringEntryVersions.findFirst({
        where: eq(schema.recurringEntryVersions.recurringEntryId, entry.id),
      });
      const period = (await version())!;
      const occurrence = () => tx.query.manualEntries.findFirst({ where: eq(schema.manualEntries.sourceId, entry.id) });
      const source = (await occurrence())!;
      const event = () => tx.query.expenseEvents.findFirst({ where: eq(schema.expenseEvents.sourceId, source.id) });
      const expense = (await event())!;
      const agreement = {
        expenseEventId: expense.id, payerMemberId: members[0].id, splitMode: "equal",
        splitDefinition: { participants: members.map(member => member.id) }, settlementStatus: "settled",
      } as const;
      await upsertSharedSettlement(context, agreement, tx);
      const readSnapshot = async () => ({
        period: await version(),
        source: await occurrence(),
        event: await event(),
        split: await tx.query.sharedExpenseSplits.findFirst({ where: eq(schema.sharedExpenseSplits.expenseEventId, expense.id) }),
        allocations: await tx.select().from(schema.expenseAllocations)
          .where(eq(schema.expenseAllocations.expenseEventId, expense.id)).orderBy(schema.expenseAllocations.id),
        shares: (await getSharedSettlementsPageData(context, tx)).trackedExpenses[0]?.shareBreakdown,
        report: (await getMonthlyReport(context, { month }, tx)).summary.expenseTotal,
      });
      const original = await readSnapshot();
      assert.equal(original.split?.settlementStatus, "settled");
      assert.deepEqual(original.allocations.map(row => row.allocatedAmount), ["100.000000"]);
      assert.deepEqual(original.shares?.map(row => Number(row.amount)), [50, 50]);
      assert.equal(original.report, 100);
      await assert.rejects(updateRecurringEntryVersion(context, {
        recurringEntryId: entry.id, versionId: period.id, amount: 100,
        currency: "CAD", normalizationMode: "monthly_average",
      }, tx), /settled split/i);
      assert.deepEqual(await readSnapshot(), original);
      await assert.rejects(updateRecurringEntry(context, entry.id, { ...rule, active: false }, tx), /settled split/i);
      assert.equal((await tx.query.manualRecurringExpenses.findFirst({ where: eq(schema.manualRecurringExpenses.id, entry.id) }))?.active, true);
      assert.deepEqual(await readSnapshot(), original);
      await assert.rejects(updateRecurringEntry(context, entry.id, {
        ...rule, title: "Renamed", active: true,
        versionUpdate: { versionId: period.id, amount: 120, currency: "ILS", normalizationMode: "none" },
      }, tx), /settled split/i);
      assert.equal((await tx.query.manualRecurringExpenses.findFirst({ where: eq(schema.manualRecurringExpenses.id, entry.id) }))?.title, "Rent");
      assert.deepEqual(await readSnapshot(), original);
      await assert.rejects(deleteRecurringEntry(context, entry.id, tx), /settled split/i);
      assert.deepEqual(await readSnapshot(), original);
      await createRecurringEntryVersion(context, {
        recurringEntryId: entry.id, effectiveStartMonth: nextMonthString(month),
        amount: 120, currency: "CAD", normalizationMode: "monthly_average", recurrenceRule: "monthly",
      }, tx);
      const scheduled = await readSnapshot();
      assert.deepEqual(scheduled.split, original.split);
      assert.deepEqual(scheduled.allocations, original.allocations);
      assert.equal(scheduled.report, 100);
      await upsertSharedSettlement(context, agreement, tx);
      assert.deepEqual(await readSnapshot(), scheduled);
      // An ordinary save from an editor opened before settlement must not reopen it.
      for (const change of [
        { settlementStatus: "open" },
        { payerMemberId: members[1].id },
        { payerMemberId: members[1].id, settlementStatus: "open" },
        { settlementStatus: "ignored" },
        { splitMode: "fixed", splitDefinition: { shares: members.map(member => ({ memberId: member.id, amount: "50" })) }, settlementStatus: "open" },
      ] as const) {
        await assert.rejects(upsertSharedSettlement(context, { ...agreement, ...change }, tx), /reopen the settled split/i);
      }
      assert.deepEqual(await readSnapshot(), scheduled);
      const [displayed] = (await getSharedSettlementsPageData(context, tx)).trackedExpenses;
      const reopen = { expenseEventId: expense.id, action: "reopen", splitRevision: displayed.splitRevision! } as const;
      await upsertSharedSettlement(context, reopen, tx);
      const reopened = await readSnapshot();
      assert.deepEqual(reopened, {
        ...scheduled,
        split: { ...scheduled.split, settlementStatus: "open", updatedAt: reopened.split!.updatedAt },
      });
      await upsertSharedSettlement(context, reopen, tx);
      assert.deepEqual(await readSnapshot(), reopened);
      const [openItem] = (await getSharedSettlementsPageData(context, tx)).trackedExpenses;
      const observed = {
        totalAmount: openItem.totalAmount, workspaceCurrency: openItem.workspaceCurrency,
        payerMemberId: openItem.payerMemberId, splitRevision: openItem.splitRevision,
      };
      // A previously positive charge can become a refund while the equal-split editor is open.
      await tx.update(schema.expenseEvents).set({ totalAmount: "-100" }).where(eq(schema.expenseEvents.id, expense.id));
      await assert.rejects(upsertSharedSettlement(context, { ...agreement, observed }, tx), /changed/i);
      assert.deepEqual((await readSnapshot()).split, reopened.split);
      await tx.update(schema.expenseEvents).set({ totalAmount: "100" }).where(eq(schema.expenseEvents.id, expense.id));
      await assert.rejects(upsertSharedSettlement(context, {
        ...agreement, observed: { ...observed, workspaceCurrency: "CAD" },
      }, tx), /changed/i);
      // Older workspaces can retain a settled agreement after turning tracking off.
      await upsertSharedSettlement(context, { ...agreement, observed }, tx);
      const resettled = await readSnapshot();
      await assert.rejects(upsertSharedSettlement(context, reopen, tx), /changed/i);
      await assert.rejects(upsertSharedSettlement(context, { ...agreement, observed }, tx), /changed/i);
      assert.deepEqual(await readSnapshot(), resettled);
      await tx.update(schema.expenseEvents).set({ splitForSettlement: false }).where(eq(schema.expenseEvents.id, expense.id));
      const hidden = await getSharedSettlementsPageData(context, tx);
      assert.deepEqual(hidden.untrackedSettledExpenses.map(item => item.expenseEventId), [expense.id]);
      assert.equal(hidden.trackedExpenses.length, 0);
      assert.equal(hidden.needsSplitSetup.length, 0);
      assert.equal(Number(hidden.balanceSummary.amount), 0);

      await tx.update(schema.workspaceMembers).set({ isActive: false }).where(eq(schema.workspaceMembers.id, members[1].id));
      await assert.rejects(upsertSharedSettlement(context, reopen, tx), /exactly 2 active/);
      await tx.update(schema.workspaceMembers).set({ isActive: true }).where(eq(schema.workspaceMembers.id, members[1].id));
      assert.deepEqual((await getSharedSettlementsPageData(context, tx)).untrackedSettledExpenses, hidden.untrackedSettledExpenses);
      const currentReopen = { ...reopen, splitRevision: hidden.untrackedSettledExpenses[0].splitRevision };
      assert.notEqual(currentReopen.splitRevision, reopen.splitRevision);
      await assert.rejects(upsertSharedSettlement(context, reopen, tx), /changed/i);
      await upsertSharedSettlement(context, currentReopen, tx);
      const afterRecovery = await getSharedSettlementsPageData(context, tx);
      assert.equal(afterRecovery.untrackedSettledExpenses.length, 0);
      assert.equal(afterRecovery.trackedExpenses.length, 0);
      assert.deepEqual(afterRecovery.balanceSummary, hidden.balanceSummary);
      assert.equal((await event())?.splitForSettlement, false);
      await upsertSharedSettlement(context, reopen, tx);
      await tx.update(schema.expenseEvents).set({ splitForSettlement: true }).where(eq(schema.expenseEvents.id, expense.id));
      await upsertSharedSettlement(context, {
        expenseEventId: expense.id, payerMemberId: members[0].id, splitMode: "fixed",
        splitDefinition: { shares: members.map(member => ({ memberId: member.id, amount: "50" })) },
        settlementStatus: "open",
      }, tx);
      const fixed = await readSnapshot();
      for (const currency of ["ILS", "CAD"]) {
        await assert.rejects(updateRecurringEntryVersion(context, {
          recurringEntryId: entry.id, versionId: period.id, amount: 120,
          currency, normalizationMode: "monthly_average",
        }, tx), /fixed split/i);
        assert.deepEqual(await readSnapshot(), fixed);
      }
      throw rollback;
    }), error => error === rollback);
  } finally {
    await pool.end();
  }
});
