import assert from "node:assert/strict";
import test from "node:test";

import {
  buildAccountExpectationLines,
  type ExpectationAccount,
  type MonthCloseSkip,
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
  skips?: MonthCloseSkip[];
}) {
  return buildAccountExpectationLines({
    months: input.months,
    currentMonth: input.currentMonth ?? "2027-06-01",
    accounts: input.accounts ?? [account()],
    transactionCountsByAccountMonth: input.counts ?? [],
    skips: input.skips ?? [],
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
  const skips: MonthCloseSkip[] = [
    { month: "2026-04-01", subjectType: "account", subjectId: "skipped" },
    { month: "2026-04-01", subjectType: "account", subjectId: "both" },
  ];

  const past = build({ months: ["2026-04-01"], accounts, counts, skips });
  assert.deepEqual(statuses(past, "2026-04-01"), [
    ["received", "received"],
    ["skipped", "skipped"],
    ["waiting", "waiting"],
    ["both", "received"],
  ]);

  const current = build({ months: ["2026-04-01"], currentMonth: "2026-04-01", accounts, counts, skips });
  assert.deepEqual(statuses(current, "2026-04-01"), [
    ["received", "received"],
    ["skipped", "skipped"],
    ["waiting", "due"],
    ["both", "received"],
  ]);
});

test("accounts without transactions give no line and unknown skips are ignored", () => {
  const lines = build({
    months: ["2026-05-01"],
    accounts: [account({ accountId: "never-used", firstTransactionDate: null, lastTransactionDate: null }), account()],
    skips: [
      { month: "2026-05-01", subjectType: "account", subjectId: "deleted-card" },
      { month: "2026-05-01", subjectType: "recurring_rule", subjectId: "card-a" },
    ],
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
    lastTransactionDate: "2026-03-14",
    expectedUntilMonth: null,
  });
});
