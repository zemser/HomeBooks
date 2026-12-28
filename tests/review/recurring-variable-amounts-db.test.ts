import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

import * as schema from "../../src/db/schema";
import { getRecurringMonthStatuses } from "../../src/features/month-close/recurring-months";
import { respondToMonthCloseRequest, type RunInCurrentWorkspace } from "../../src/features/month-close/requests";
import { respondToVariableAmountRequest } from "../../src/features/recurring/variable-amount-request";
import {
  recordVariableRecurringAmount,
  VariableRecurringAmountError,
} from "../../src/features/recurring/variable-amounts";
import {
  createRecurringEntry,
  materializeRecurringEntriesForRange,
  updateRecurringEntry,
} from "../../src/features/recurring/service";
import type { CurrentWorkspaceContext } from "../../src/features/workspaces/current-context";

type TestDb = ReturnType<typeof drizzle<typeof schema>>;
type TestTx = Parameters<Parameters<TestDb["transaction"]>[0]>[0];

const requiresDatabase = { skip: !process.env.TEST_DATABASE_URL };
const today = new Date("2026-12-10T12:00:00Z");
const ruleInput = {
  title: "Salary",
  eventKind: "income",
  classificationType: "income",
  effectiveStartMonth: "2026-09",
  amount: 9000,
  currency: "ILS",
  normalizationMode: "none",
  recurrenceRule: "monthly",
} as const;

async function withRolledBackTransaction(run: (tx: TestTx) => Promise<void>) {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  const rollback = new Error("rollback test fixtures");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      await run(tx);
      throw rollback;
    }), (error: unknown) => error === rollback);
  } finally {
    await pool.end();
  }
}

async function seedWorkspace(tx: TestTx, name: string): Promise<CurrentWorkspaceContext> {
  const [workspace] = await tx.insert(schema.workspaces).values({ name, baseCurrency: "ILS" }).returning();
  const [user] = await tx.insert(schema.users).values({
    displayName: "Member 1",
    email: `${randomUUID()}@example.test`,
  }).returning();
  const [member] = await tx.insert(schema.workspaceMembers).values({
    workspaceId: workspace.id,
    userId: user.id,
    role: "member",
  }).returning();
  return { workspaceId: workspace.id, userId: user.id, memberId: member.id, baseCurrency: "ILS" };
}

async function seedVariableRule(tx: TestTx, context: CurrentWorkspaceContext) {
  const entry = await createRecurringEntry(context, { ...ruleInput, receivedByMemberId: context.memberId, amountVaries: true }, tx);
  return entry.id;
}

async function generatedRows(tx: TestTx, recurringEntryId: string) {
  const rows = await tx
    .select({ eventDate: schema.manualEntries.eventDate, originalAmount: schema.manualEntries.originalAmount })
    .from(schema.manualEntries)
    .where(and(
      eq(schema.manualEntries.sourceType, "recurring_generated"),
      eq(schema.manualEntries.sourceId, recurringEntryId),
    ));
  return rows.sort((left, right) => left.eventDate.localeCompare(right.eventDate));
}

function runIn(context: CurrentWorkspaceContext, tx: TestTx): RunInCurrentWorkspace {
  return (callback) => callback(context, tx);
}

function amountRequest(body: unknown) {
  return new Request("http://localhost/api/recurring/rule/amounts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

test("the materializer never generates or deletes rows for a variable rule", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const context = await seedWorkspace(tx, "Variable materializer test");
    const ruleId = await seedVariableRule(tx, context);
    assert.deepEqual(await generatedRows(tx, ruleId), []);

    await recordVariableRecurringAmount(context, { recurringEntryId: ruleId, month: "2026-10-01", amount: "8,750.5" }, tx, today);
    await materializeRecurringEntriesForRange(context, { startMonth: "2026-09", endMonth: "2026-12" }, tx);

    const rows = await generatedRows(tx, ruleId);
    assert.deepEqual(rows.map((row) => [row.eventDate, Number(row.originalAmount)]), [["2026-10-01", 8750.5]]);
    const [override] = await tx
      .select({ overrideType: schema.manualEntryOverrides.overrideType })
      .from(schema.manualEntryOverrides)
      .innerJoin(schema.manualEntries, eq(schema.manualEntries.id, schema.manualEntryOverrides.manualEntryId))
      .where(eq(schema.manualEntries.sourceId, ruleId));
    assert.equal(override?.overrideType, "amount");
  });
});

test("switching a variable rule back to fixed keeps the entered amount", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const context = await seedWorkspace(tx, "Variable switch test");
    const ruleId = await seedVariableRule(tx, context);
    await recordVariableRecurringAmount(context, { recurringEntryId: ruleId, month: "2026-10-01", amount: "8750.50" }, tx, today);

    await updateRecurringEntry(context, ruleId, {
      title: ruleInput.title,
      eventKind: ruleInput.eventKind,
      classificationType: ruleInput.classificationType,
      receivedByMemberId: context.memberId,
      active: true,
      amountVaries: false,
    }, tx);

    const amounts = new Map((await generatedRows(tx, ruleId)).map((row) => [row.eventDate, Number(row.originalAmount)]));
    assert.equal(amounts.get("2026-10-01"), 8750.5);
    assert.equal(amounts.get("2026-09-01"), 9000);
  });
});

test("edits to a variable rule reach entered rows without creating or deleting months", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const context = await seedWorkspace(tx, "Variable edit test");
    const ruleId = await seedVariableRule(tx, context);
    await recordVariableRecurringAmount(context, { recurringEntryId: ruleId, month: "2026-09-01", amount: "800" }, tx, today);
    await recordVariableRecurringAmount(context, { recurringEntryId: ruleId, month: "2026-11-01", amount: "900" }, tx, today);

    await updateRecurringEntry(context, ruleId, {
      title: "Salary (net)",
      eventKind: ruleInput.eventKind,
      classificationType: ruleInput.classificationType,
      receivedByMemberId: context.memberId,
      active: true,
      amountVaries: true,
      effectiveStartMonth: "2026-10",
    }, tx);

    const rows = await tx
      .select({ eventDate: schema.manualEntries.eventDate, title: schema.manualEntries.title, originalAmount: schema.manualEntries.originalAmount })
      .from(schema.manualEntries)
      .where(eq(schema.manualEntries.sourceId, ruleId));
    assert.deepEqual(
      rows.map((row) => [row.eventDate, row.title, Number(row.originalAmount)]).sort(),
      [["2026-09-01", "Salary", 800], ["2026-11-01", "Salary (net)", 900]],
    );
  });
});

test("recording a variable amount rejects invalid input and repeated entries", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const context = await seedWorkspace(tx, "Variable rejection test");
    const ruleId = await seedVariableRule(tx, context);
    const fixed = await createRecurringEntry(context, { ...ruleInput, title: "Fixed", receivedByMemberId: context.memberId }, tx);
    const record = (month: string, amount: string, recurringEntryId = ruleId) =>
      recordVariableRecurringAmount(context, { recurringEntryId, month, amount }, tx, today);
    const rejectsWith = (status: number) => (error: unknown) =>
      error instanceof VariableRecurringAmountError && error.status === status;

    await assert.rejects(record("2026-10-01", "0"), rejectsWith(400));
    await assert.rejects(record("2026-10-01", "-5"), rejectsWith(400));
    await assert.rejects(record("2026-10-01", "12.345"), rejectsWith(400));
    await assert.rejects(record("2026-10-01", "1234567890123.45"), rejectsWith(400));
    await assert.rejects(record("2026-08-01", "100"), rejectsWith(400));
    await assert.rejects(record("2027-01-01", "100"), rejectsWith(400));
    await assert.rejects(record("2026-10-01", "100", fixed.id), rejectsWith(409));
    await assert.rejects(record("2026-10-01", "100", randomUUID()), rejectsWith(404));

    await record("2026-10-01", "100");
    await assert.rejects(record("2026-10-01", "200"), rejectsWith(409));
  });
});

test("a finished month waits on a variable rule until it is entered or skipped", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const context = await seedWorkspace(tx, "Variable status test");
    const ruleId = await seedVariableRule(tx, context);
    const months = ["2026-09-01", "2026-10-01", "2026-11-01", "2026-12-01"];
    await recordVariableRecurringAmount(context, { recurringEntryId: ruleId, month: "2026-10-01", amount: "100" }, tx, today);
    const skip = await respondToMonthCloseRequest(new Request("http://localhost/api/month-close", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month: "2026-11-01", subjectType: "recurring_rule", subjectId: ruleId }),
    }), "skip", runIn(context, tx));
    assert.equal(skip.status, 200);

    const statuses = await getRecurringMonthStatuses(context, months, tx, { now: today });
    assert.deepEqual(months.map((month) => statuses.get(month)?.ruleLines[0]?.status), ["waiting", "entered", "skipped", "due"]);
    assert.equal(statuses.get("2026-09-01")?.status, "missing");
    assert.equal(statuses.get("2026-10-01")?.status, "complete");
    assert.equal(statuses.get("2026-11-01")?.status, "complete");
  });
});

test("the amounts route answers 404 for unknown rules and 400 for invalid bodies", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const own = await seedWorkspace(tx, "Own workspace");
    const foreign = await seedWorkspace(tx, "Foreign workspace");
    const foreignRuleId = await seedVariableRule(tx, foreign);
    const validBody = { month: "2026-10-01", amount: "100" };

    const notUuid = await respondToVariableAmountRequest(amountRequest(validBody), "rule-1", runIn(own, tx), today);
    assert.equal(notUuid.status, 404);
    const foreignRule = await respondToVariableAmountRequest(amountRequest(validBody), foreignRuleId, runIn(own, tx), today);
    assert.equal(foreignRule.status, 404);

    for (const body of ["not json", { month: "2026-10", amount: "100" }, { month: "2026-10-01" }, { ...validBody, extra: true }, { ...validBody, amount: "abc" }]) {
      const response = await respondToVariableAmountRequest(amountRequest(body), foreignRuleId, runIn(foreign, tx), today);
      assert.equal(response.status, 400, JSON.stringify(body));
      assert.equal(typeof ((await response.json()) as { error?: unknown }).error, "string");
    }

    const created = await respondToVariableAmountRequest(amountRequest(validBody), foreignRuleId, runIn(foreign, tx), today);
    assert.equal(created.status, 201);
  });
});
