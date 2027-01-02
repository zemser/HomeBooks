import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../../src/db/schema";
import {
  MonthCloseSubjectNotFoundError,
  MonthCloseValidationError,
  setAccountExpected,
  skipMonthExpectation,
  unskipMonthExpectation,
} from "../../src/features/month-close/actions";
import { getAccountExpectations } from "../../src/features/month-close/expectations";
import {
  respondToMonthCloseRequest,
  type RunInCurrentWorkspace,
} from "../../src/features/month-close/requests";
import type { CurrentWorkspaceContext } from "../../src/features/workspaces/current-context";

type TestDb = ReturnType<typeof drizzle<typeof schema>>;
type TestTx = Parameters<Parameters<TestDb["transaction"]>[0]>[0];

const requiresDatabase = { skip: !process.env.TEST_DATABASE_URL };

async function seedWorkspaceWithCard(tx: TestTx, name: string) {
  const [workspace] = await tx.insert(schema.workspaces).values({ name, baseCurrency: "ILS" }).returning();
  const [user] = await tx.insert(schema.users).values({ displayName: "Member", email: `${randomUUID()}@example.test` }).returning();
  const [member] = await tx.insert(schema.workspaceMembers).values({ workspaceId: workspace.id, userId: user.id, role: "owner" }).returning();
  const [card] = await tx.insert(schema.financialAccounts).values({ workspaceId: workspace.id, accountType: "credit_card", displayName: "Card" }).returning();
  const context: CurrentWorkspaceContext = { workspaceId: workspace.id, userId: user.id, memberId: member.id, baseCurrency: "ILS" };
  return { context, cardId: card.id };
}

async function withRolledBackTransaction(callback: (tx: TestTx) => Promise<void>) {
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  const db = drizzle(pool, { schema });
  const rollback = new Error("rollback month-close fixtures");
  try {
    await assert.rejects(db.transaction(async (tx) => {
      await callback(tx);
      throw rollback;
    }), (error) => error === rollback);
  } finally {
    await pool.end();
  }
}

function skipRows(tx: TestTx, workspaceId: string) {
  return tx.select().from(schema.monthCloseSkips).where(eq(schema.monthCloseSkips.workspaceId, workspaceId));
}

function jsonRequest(method: string, body: unknown) {
  return new Request("http://localhost/api/month-close", {
    method,
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const workspaceRunnerNeverCalled: RunInCurrentWorkspace = async () => {
  throw new Error("invalid payloads must be rejected before touching the workspace");
};

test("skip rejects an account from another workspace", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const own = await seedWorkspaceWithCard(tx, "Own workspace");
    const foreign = await seedWorkspaceWithCard(tx, "Foreign workspace");
    const input = { month: "2026-11-01", subjectType: "account" as const, subjectId: foreign.cardId };

    await assert.rejects(skipMonthExpectation(own.context, input, tx), MonthCloseSubjectNotFoundError);
    await assert.rejects(unskipMonthExpectation(own.context, input, tx), MonthCloseSubjectNotFoundError);
    assert.equal((await skipRows(tx, own.context.workspaceId)).length, 0);
    assert.equal((await skipRows(tx, foreign.context.workspaceId)).length, 0);
  });
});

test("repeat skip and unskip of a missing row are no-ops", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const { context, cardId } = await seedWorkspaceWithCard(tx, "Skip workspace");
    const input = { month: "2026-11-01", subjectType: "account" as const, subjectId: cardId };

    await unskipMonthExpectation(context, input, tx);
    assert.equal((await skipRows(tx, context.workspaceId)).length, 0);

    await skipMonthExpectation(context, input, tx);
    await skipMonthExpectation(context, input, tx);
    const rows = await skipRows(tx, context.workspaceId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].skippedByUserId, context.userId);

    await unskipMonthExpectation(context, input, tx);
    await unskipMonthExpectation(context, input, tx);
    assert.equal((await skipRows(tx, context.workspaceId)).length, 0);
  });
});

test("stop expecting stores the month before stopFromMonth and expect again clears it", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const { context, cardId } = await seedWorkspaceWithCard(tx, "Switch workspace");
    const [batch] = await tx.insert(schema.imports).values({
      workspaceId: context.workspaceId,
      uploadedByUserId: context.userId,
      type: "bank",
      fileKind: "csv",
      originalFilename: "card.csv",
      storagePath: "test",
      fileChecksum: randomUUID(),
      importStatus: "completed",
    }).returning();
    await tx.insert(schema.transactions).values({
      workspaceId: context.workspaceId,
      accountId: cardId,
      importId: batch.id,
      transactionDate: "2026-08-15",
      description: "August purchase",
      originalCurrency: "ILS",
      originalAmount: "50",
      workspaceCurrency: "ILS",
      normalizedAmount: "50",
      direction: "debit",
      dedupeHash: randomUUID(),
    });
    const today = new Date("2026-12-28T12:00:00.000Z");
    const readExpectedUntil = async () => (await tx
      .select({ expectedUntilMonth: schema.financialAccounts.expectedUntilMonth })
      .from(schema.financialAccounts)
      .where(eq(schema.financialAccounts.id, cardId)))[0].expectedUntilMonth;

    assert.deepEqual(await setAccountExpected(context, { accountId: cardId, expected: false, today }, tx), {
      accountId: cardId,
      expectedUntilMonth: "2026-11-01",
    });
    assert.equal(await readExpectedUntil(), "2026-11-01");

    assert.deepEqual(
      await setAccountExpected(context, { accountId: cardId, expected: false, stopFromMonth: "2026-10-01", today }, tx),
      { accountId: cardId, expectedUntilMonth: "2026-09-01" },
    );
    const expectations = await getAccountExpectations(
      context,
      ["2026-09-01", "2026-10-01", "2026-11-01"],
      tx,
      today,
    );
    assert.equal(expectations.linesByMonth.get("2026-09-01")?.length, 1);
    assert.equal(expectations.linesByMonth.get("2026-10-01")?.length, 0);
    assert.equal(expectations.linesByMonth.get("2026-11-01")?.length, 0);
    assert.equal(expectations.notExpectedByMonth.get("2026-10-01")?.length, 1);
    assert.equal(expectations.notExpectedByMonth.get("2026-11-01")?.length, 1);

    for (const stopFromMonth of ["2026-07-01", "2026-08-01"]) {
      await assert.rejects(
        setAccountExpected(context, { accountId: cardId, expected: false, stopFromMonth, today }, tx),
        MonthCloseValidationError,
        `stop from ${stopFromMonth} is at or before the last transaction month`,
      );
    }
    assert.equal(await readExpectedUntil(), "2026-09-01");
    assert.deepEqual(
      await setAccountExpected(context, { accountId: cardId, expected: false, stopFromMonth: "2026-09-01", today }, tx),
      { accountId: cardId, expectedUntilMonth: "2026-08-01" },
    );
    await assert.rejects(
      setAccountExpected(context, { accountId: cardId, expected: false, stopFromMonth: "2027-01-01", today }, tx),
      MonthCloseValidationError,
    );

    const runInOwnWorkspace: RunInCurrentWorkspace = (callback) => callback(context, tx);
    const earlierRes = await respondToMonthCloseRequest(
      jsonRequest("PATCH", { accountId: cardId, expected: false, stopFromMonth: "2026-08-01" }),
      "set_account_expected",
      runInOwnWorkspace,
      today,
    );
    assert.equal(earlierRes.status, 400);
    assert.match(((await earlierRes.json()) as { error: string }).error, /after the card's last transaction month/);
    const futureRes = await respondToMonthCloseRequest(
      jsonRequest("PATCH", { accountId: cardId, expected: false, stopFromMonth: "2027-01-01" }),
      "set_account_expected",
      runInOwnWorkspace,
      today,
    );
    assert.equal(futureRes.status, 400);

    await setAccountExpected(context, { accountId: cardId, expected: true, today }, tx);
    assert.equal(await readExpectedUntil(), null);
  });
});

test("the month-close route rejects invalid bodies with 400", async () => {
  const invalidRequests: Array<[Parameters<typeof respondToMonthCloseRequest>[1], string, unknown]> = [
    ["skip", "POST", "not json"],
    ["skip", "POST", { month: "2026-11", subjectType: "account", subjectId: randomUUID() }],
    ["skip", "POST", { month: "2026-11-15", subjectType: "account", subjectId: randomUUID() }],
    ["skip", "POST", { month: "2026-11-01", subjectType: "budget", subjectId: randomUUID() }],
    ["unskip", "DELETE", { month: "2026-11-01", subjectType: "account", subjectId: "card-1" }],
    ["unskip", "DELETE", { month: "2026-11-01", subjectType: "account", subjectId: randomUUID(), extra: true }],
    ["set_account_expected", "PATCH", { accountId: randomUUID(), expected: "no" }],
    ["set_account_expected", "PATCH", { accountId: randomUUID(), expected: false, stopFromMonth: "2026-10" }],
    ["set_account_expected", "PATCH", { accountId: randomUUID(), expected: true, stopFromMonth: "2026-10-01" }],
    ["set_account_expected", "PATCH", { accountId: randomUUID() }],
  ];

  for (const [operation, method, body] of invalidRequests) {
    const response = await respondToMonthCloseRequest(jsonRequest(method, body), operation, workspaceRunnerNeverCalled);
    assert.equal(response.status, 400, `${operation} ${JSON.stringify(body)}`);
    assert.equal(typeof ((await response.json()) as { error?: unknown }).error, "string");
  }
});

test("expect again rejects a stopFromMonth instead of ignoring it", async () => {
  const response = await respondToMonthCloseRequest(
    jsonRequest("PATCH", { accountId: randomUUID(), expected: true, stopFromMonth: "2026-10-01" }),
    "set_account_expected",
    workspaceRunnerNeverCalled,
  );
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "stopFromMonth is only allowed when expected is false." });
});

test("the month-close route answers 404 for an account in another workspace", requiresDatabase, async () => {
  await withRolledBackTransaction(async (tx) => {
    const own = await seedWorkspaceWithCard(tx, "Own workspace");
    const foreign = await seedWorkspaceWithCard(tx, "Foreign workspace");
    const runInOwnWorkspace: RunInCurrentWorkspace = (callback) => callback(own.context, tx);
    const skipBody = { month: "2026-11-01", subjectType: "account", subjectId: foreign.cardId };

    for (const [operation, method, body] of [
      ["skip", "POST", skipBody],
      ["unskip", "DELETE", skipBody],
      ["set_account_expected", "PATCH", { accountId: foreign.cardId, expected: false }],
    ] as const) {
      const response = await respondToMonthCloseRequest(jsonRequest(method, body), operation, runInOwnWorkspace);
      assert.equal(response.status, 404, operation);
      assert.deepEqual(await response.json(), { error: "Account not found." });
    }

    const ownSkip = await respondToMonthCloseRequest(
      jsonRequest("POST", { ...skipBody, subjectId: own.cardId }),
      "skip",
      runInOwnWorkspace,
    );
    assert.equal(ownSkip.status, 200);
  });
});
