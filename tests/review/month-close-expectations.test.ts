import assert from "node:assert/strict";
import test from "node:test";

import {
  buildAccountExpectationLines,
  buildNotExpectedAccounts,
  countDueLines,
  countWaitingLines,
  type AccountMonthSkip,
  type ExpectationAccount,
} from "../../src/features/month-close/expectations";

function account(overrides: Partial<ExpectationAccount> = {}): ExpectationAccount {
  return {
    accountId: "card-a",
    displayName: "Card A",
    ownerMemberId: "member-a",
    ownerName: "Member A",
    sourceName: "Example Bank",
    firstTransactionDate: "2026-03-14",
    lastTransactionDate: "2026-03-14",
    expectedUntilMonth: null,
    ...overrides,
  };
}

function build(input: {
  months: string[];
  currentMonth?: string;
  accounts?: ExpectationAccount[];
  counts?: { accountId: string; month: string; transactionCount: number }[];
  accountSkips?: AccountMonthSkip[];
}) {
  return buildAccountExpectationLines({
    months: input.months,
    currentMonth: input.currentMonth ?? "2027-06-01",
    accounts: input.accounts ?? [account()],
    transactionCountsByAccountMonth: input.counts ?? [],
    accountSkips: input.accountSkips ?? [],
  });
}

function statuses(lines: Map<string, { accountId: string; status: string }[]>, month: string) {
  return (lines.get(month) ?? []).map((line) => [line.accountId, line.status]);
}

test("an account is expected from the month of its first transaction", () => {
  const lines = build({ months: ["2026-02-01", "2026-03-01"] });

  assert.deepEqual(statuses(lines, "2026-02-01"), []);
  assert.deepEqual(statuses(lines, "2026-03-01"), [["card-a", "waiting"]]);
});

test("expected_until_month keeps the account through that month only", () => {
  const lines = build({
    months: ["2026-12-01", "2027-01-01"],
    accounts: [account({ expectedUntilMonth: "2026-12-01" })],
  });

  assert.deepEqual(statuses(lines, "2026-12-01"), [["card-a", "waiting"]]);
  assert.deepEqual(statuses(lines, "2027-01-01"), []);
});

test("line status follows transactions, skips, and the current month", () => {
  const accounts = [
    account({ accountId: "received", displayName: "A received" }),
    account({ accountId: "skipped", displayName: "B skipped" }),
    account({ accountId: "waiting", displayName: "C waiting" }),
    account({ accountId: "both", displayName: "D both" }),
  ];
  const counts = [
    { accountId: "received", month: "2026-04-01", transactionCount: 3 },
    { accountId: "both", month: "2026-04-01", transactionCount: 1 },
  ];
  const accountSkips: AccountMonthSkip[] = [
    { accountId: "skipped", month: "2026-04-01" },
    { accountId: "both", month: "2026-04-01" },
  ];

  const past = build({ months: ["2026-04-01"], accounts, counts, accountSkips });
  assert.deepEqual(statuses(past, "2026-04-01"), [
    ["received", "received"],
    ["skipped", "skipped"],
    ["waiting", "waiting"],
    ["both", "received"],
  ]);

  const current = build({ months: ["2026-04-01"], currentMonth: "2026-04-01", accounts, counts, accountSkips });
  assert.deepEqual(statuses(current, "2026-04-01"), [
    ["received", "received"],
    ["skipped", "skipped"],
    ["waiting", "due"],
    ["both", "received"],
  ]);
});

test("a future month lists unreceived cards as upcoming, not due, and counts neither", () => {
  const counts = [{ accountId: "received", month: "2026-05-01", transactionCount: 2 }];
  const accounts = [account({ accountId: "received", displayName: "A received" }), account({ accountId: "quiet", displayName: "B quiet" })];
  const lines = build({ months: ["2026-04-01", "2026-05-01"], currentMonth: "2026-04-01", accounts, counts });

  assert.deepEqual(statuses(lines, "2026-04-01"), [["received", "due"], ["quiet", "due"]]);
  assert.deepEqual(statuses(lines, "2026-05-01"), [["received", "received"], ["quiet", "upcoming"]]);
  assert.equal(countDueLines(lines.get("2026-05-01")), 0);
  assert.equal(countWaitingLines(lines.get("2026-05-01")), 0);
});

test("accounts without transactions give no line and skips for unknown accounts are ignored", () => {
  const lines = build({
    months: ["2026-05-01"],
    accounts: [account({ accountId: "never-used", firstTransactionDate: null, lastTransactionDate: null }), account()],
    accountSkips: [{ accountId: "deleted-card", month: "2026-05-01" }],
  });

  assert.deepEqual(statuses(lines, "2026-05-01"), [["card-a", "waiting"]]);
});

test("lines carry display fields without the first transaction date", () => {
  const [line] = build({ months: ["2026-03-01"] }).get("2026-03-01") ?? [];

  assert.deepEqual(line, {
    accountId: "card-a",
    displayName: "Card A",
    ownerMemberId: "member-a",
    ownerName: "Member A",
    sourceName: "Example Bank",
    status: "waiting",
    transactionCount: 0,
    lastTransactionDate: "2026-03-14",
    expectedUntilMonth: null,
  });
});

test("received lines carry that month's transaction count", () => {
  const lines = build({
    months: ["2026-04-01"],
    counts: [{ accountId: "card-a", month: "2026-04-01", transactionCount: 34 }],
  });

  assert.equal(lines.get("2026-04-01")?.[0].transactionCount, 34);
});

test("a card stopped before the month is listed once as not expected", () => {
  const notExpected = buildNotExpectedAccounts({
    months: ["2026-02-01", "2026-12-01", "2027-01-01"],
    accounts: [
      account({ accountId: "stopped", displayName: "B stopped", expectedUntilMonth: "2026-12-01" }),
      account({ accountId: "expected", displayName: "A expected" }),
      account({ accountId: "never-used", displayName: "C never used", firstTransactionDate: null, expectedUntilMonth: "2026-12-01" }),
    ],
  });

  assert.deepEqual(notExpected.get("2026-02-01"), []);
  assert.deepEqual(notExpected.get("2026-12-01"), []);
  assert.deepEqual(notExpected.get("2027-01-01"), [
    { accountId: "stopped", displayName: "B stopped", ownerName: "Member A", expectedUntilMonth: "2026-12-01" },
  ]);
});

test("waiting and due lines are counted separately", () => {
  const lines = [
    { status: "received" as const },
    { status: "skipped" as const },
    { status: "waiting" as const },
    { status: "due" as const },
    { status: "due" as const },
  ];
  assert.equal(countWaitingLines(lines), 1);
  assert.equal(countDueLines(lines), 2);
  assert.equal(countWaitingLines(undefined), 0);
  assert.equal(countDueLines(undefined), 0);
});
