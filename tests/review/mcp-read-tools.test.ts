import assert from "node:assert/strict";
import test from "node:test";

import { createMcpHandlers } from "../../src/features/mcp/handler";
import {
  buildMcpCompleteness,
  completenessArgs,
  completenessLimitations,
  resolveCompletenessMonth,
  resolveManualEntryOwnerId,
  type McpCompletenessInputs,
} from "../../src/features/mcp/completeness";
import { maskDigitRuns } from "../../src/features/mcp/masking";
import {
  accountsArgs,
  buildMcpAccountFreshness,
  buildMcpPortfolio,
  portfolioArgs,
} from "../../src/features/mcp/portfolio";
import { McpToolError } from "../../src/features/mcp/tools";
import { buildMonthCompleteness } from "../../src/features/reporting/monthly-report";
import type { InvestmentAccountHoldingsSnapshot, PersistedInvestmentHolding } from "../../src/features/investments/types";
import { currentMonthString } from "../../src/features/recurring/utils";

const ownerA = "11111111-1111-4111-8111-111111111111";
const ownerB = "22222222-2222-4222-8222-222222222222";
const accountA1 = "aaaaaaaa-0000-4000-8000-000000000001";
const accountA2 = "aaaaaaaa-0000-4000-8000-000000000002";
const accountB1 = "bbbbbbbb-0000-4000-8000-000000000001";
const today = new Date(Date.UTC(2026, 2, 11, 12));

function holding(assetName: string, marketValue: number): PersistedInvestmentHolding {
  return {
    assetName,
    assetSymbol: null,
    assetType: "fund",
    assetTypeSource: "saved",
    quantity: null,
    marketValue,
    marketValueCurrency: "ILS",
    normalizedMarketValue: marketValue,
    costBasis: null,
    gainLoss: null,
  };
}

function snapshot(
  accountId: string,
  ownerMemberId: string,
  snapshotDate: string,
  holdings: PersistedInvestmentHolding[],
): InvestmentAccountHoldingsSnapshot {
  return {
    accountId,
    accountDisplayName: `Account ${accountId.slice(0, 4)}`,
    ownerMemberId,
    ownerDisplayName: ownerMemberId === ownerA ? "Member A" : "Member B",
    sourceName: "Example Broker",
    snapshotDate,
    importId: "import-1",
    importCreatedAt: "2026-03-01T00:00:00.000Z",
    importOriginalFilename: "export.csv",
    holdingCount: holdings.length,
    totalMarketValue: holdings.reduce((sum, item) => sum + item.marketValue, 0),
    totalCostBasis: null,
    totalGainLoss: null,
    previousSnapshotDate: null,
    previousTotalMarketValue: null,
    holdings,
  };
}

const snapshots = [
  snapshot(accountA1, ownerA, "2026-03-01", [holding("Fund One", 300), holding("Fund Two", 700)]),
  snapshot(accountA2, ownerA, "2026-01-24", [holding("Fund Three", 500)]),
  snapshot(accountB1, ownerB, "2026-03-01", [holding("Fund 500", 250), holding("Cash", 0.5)]),
];

function portfolio(args: { ownerMemberId?: string; accountId?: string } = {}) {
  return buildMcpPortfolio({
    snapshots,
    args,
    knownMemberIds: new Set([ownerA, ownerB]),
    knownAccountIds: new Set([accountA1, accountA2, accountB1]),
    workspaceCurrency: "ILS",
    today,
  });
}

function completenessInputs(overrides: Partial<McpCompletenessInputs> = {}): McpCompletenessInputs {
  return {
    month: "2026-03",
    currentMonth: "2026-03",
    report: {
      month: "2026-03-01",
      status: "in_progress",
      importedTransactionCount: 4,
      reviewedTransactionCount: 3,
      pendingTransactionCount: 1,
      reportableTransactionCount: 3,
      excludedTransactionCount: 0,
      manualEntryCount: 3,
      pendingFx: [{ currency: "USD", amount: "10", count: 2, flow: "debit" }],
    },
    recurring: { status: "missing", missingRuleTitles: ["Example rule"] },
    accounts: [
      { accountId: "fa-1", displayName: "Card 1234567890", ownerName: "Member A", source: "Example Bank", transactionCountInMonth: 4, lastTransactionDateEver: "2026-03-09" },
      { accountId: "fa-2", displayName: "Checking", ownerName: null, source: null, transactionCountInMonth: 0, lastTransactionDateEver: "2026-01-30" },
    ],
    importSources: [{ source: "Example Bank", type: "bank", lastCompletedImportAt: "2026-03-10T08:00:00.000Z", importsCompletedInMonth: 1 }],
    manualEntryGroups: [
      { personalOwnerMemberId: ownerA, receivedByMemberId: null, payerMemberId: ownerB, eventKind: "expense", sourceType: "one_time_manual", count: 1 },
      { personalOwnerMemberId: null, receivedByMemberId: ownerB, payerMemberId: null, eventKind: "income", sourceType: "recurring_generated", count: 1 },
      { personalOwnerMemberId: null, receivedByMemberId: null, payerMemberId: ownerA, eventKind: "expense", sourceType: "one_time_manual", count: 1 },
      { personalOwnerMemberId: null, receivedByMemberId: null, payerMemberId: null, eventKind: "expense", sourceType: "one_time_manual", count: 2 },
    ],
    memberNames: new Map([[ownerA, "Member A"], [ownerB, "Member B"]]),
    activeMembers: [
      { memberId: ownerB, name: "Member B 1234567" },
      { memberId: ownerA, name: "Member A" },
    ],
    investments: buildMcpAccountFreshness([], [], today),
    ...overrides,
  };
}

test("maskDigitRuns keeps the last four digits of long runs only", () => {
  assert.equal(maskDigitRuns("Brokerage 123456789"), "Brokerage ****6789");
  assert.equal(maskDigitRuns("1234-5678-9012"), "****9012");
  assert.equal(maskDigitRuns("Fund 500"), "Fund 500");
  assert.equal(maskDigitRuns("2026"), "2026");
  assert.equal(maskDigitRuns("חשבון 987654321 משותף"), "חשבון ****4321 משותף");
});

test("account freshness counts whole UTC days and marks missing snapshots stale", () => {
  const accounts = buildMcpAccountFreshness(
    [
      { accountId: "fresh", displayName: "Fresh", ownerMemberId: ownerA, ownerName: "Member A", source: null },
      { accountId: "old", displayName: "Old 123456", ownerMemberId: ownerA, ownerName: "Member A", source: null },
      { accountId: "empty", displayName: "Empty", ownerMemberId: null, ownerName: null, source: null },
    ],
    [
      snapshot("fresh", ownerA, "2026-03-01", [holding("Fund", 10)]),
      snapshot("old", ownerA, "2026-01-24", [holding("Fund", 20)]),
    ],
    today,
  );
  const byId = Object.fromEntries(accounts.map((account) => [account.accountId, account]));
  assert.deepEqual([byId.fresh.daysSinceSnapshot, byId.fresh.isStale], [10, false]);
  assert.deepEqual([byId.old.daysSinceSnapshot, byId.old.isStale], [46, true]);
  assert.equal(byId.old.displayName, "Old ****3456");
  assert.deepEqual(
    [byId.empty.latestSnapshotDate, byId.empty.daysSinceSnapshot, byId.empty.totalMarketValue, byId.empty.isStale, byId.empty.holdingCount],
    [null, null, null, true, 0],
  );
  assert.deepEqual(accounts.map((account) => account.accountId), ["fresh", "old", "empty"]);
});

test("portfolio owner totals add up to the household and filters only narrow accounts", () => {
  const whole = portfolio();
  const ownerTotal = whole.owners.reduce((sum, owner) => sum + owner.totalMarketValue, 0);
  assert.equal(ownerTotal, whole.household.totalMarketValue);
  assert.equal(whole.household.accountCount, 3);

  const filtered = portfolio({ accountId: accountA1 });
  assert.deepEqual(filtered.household, whole.household);
  assert.deepEqual(filtered.accounts.map((account) => account.accountId), [accountA1]);
  const percentSum = filtered.accounts[0].holdings.reduce((sum, item) => sum + (item.allocationPercent ?? 0), 0);
  assert.ok(Math.abs(percentSum - 100) < 0.01);

  assert.deepEqual(portfolio({ ownerMemberId: ownerB }).accounts.map((account) => account.accountId), [accountB1]);
  assert.throws(() => portfolio({ accountId: "cccccccc-0000-4000-8000-000000000001" }), McpToolError);
  assert.throws(() => portfolio({ ownerMemberId: "cccccccc-0000-4000-8000-000000000001" }), /Unknown owner or account/);
});

test("completeness lists limitations, resolves manual entry owners and keeps idle accounts", () => {
  const result = buildMcpCompleteness(completenessInputs());
  assert.deepEqual(result.limitations, [
    "Card statements are checked against expected accounts. Manual items without a recurring rule cannot be detected; ask the responsible member.",
    "Counts reflect what has been imported or entered so far; a current month is partial.",
  ]);
  assert.deepEqual(result.limitations, completenessLimitations);
  assert.equal(resolveManualEntryOwnerId({ personalOwnerMemberId: ownerA, receivedByMemberId: ownerB, payerMemberId: ownerB }), ownerA);
  assert.equal(resolveManualEntryOwnerId({ personalOwnerMemberId: null, receivedByMemberId: ownerB, payerMemberId: ownerA }), ownerB);
  assert.equal(resolveManualEntryOwnerId({ personalOwnerMemberId: null, receivedByMemberId: null, payerMemberId: ownerA }), ownerA);
  assert.equal(resolveManualEntryOwnerId({ personalOwnerMemberId: null, receivedByMemberId: null, payerMemberId: null }), null);
  assert.deepEqual(result.manualEntries, [
    { ownerName: "Member A", eventKind: "expense", origin: "one_time", count: 2 },
    { ownerName: "Member B", eventKind: "income", origin: "recurring", count: 1 },
    { ownerName: null, eventKind: "expense", origin: "one_time", count: 2 },
  ]);
  assert.deepEqual(result.accounts.find((account) => account.accountId === "fa-2")?.transactionCountInMonth, 0);
  assert.equal(result.accounts[0].displayName, "Card ****7890");
  assert.deepEqual(result.recurring, { status: "missing", missingRuleCount: 1 });
  assert.equal(result.report.pendingFxCount, 2);
  assert.equal(result.isCurrentMonth, true);
});

test("completeness masks expected accounts and a waiting card keeps the month in progress", () => {
  const expectedAccounts = [
    { accountId: "fa-1", displayName: "Card 1234567890", ownerMemberId: ownerA, ownerName: "Member A 7654321", sourceName: "Example Bank", status: "waiting" as const, transactionCount: 0, lastTransactionDate: "2026-02-27", expectedUntilMonth: null },
  ];
  const reviewedCounts = {
    importedTransactionCount: 2,
    reviewedTransactionCount: 2,
    reportableTransactionCount: 2,
    excludedTransactionCount: 0,
    manualEntryCount: 0,
  };
  const report = buildMonthCompleteness("2026-03-01", { ...reviewedCounts, waitingAccountCount: 1, expectedAccounts });
  const result = buildMcpCompleteness(completenessInputs({ month: "2026-03", currentMonth: "2026-04", report }));

  assert.equal(result.report.status, "in_progress");
  assert.deepEqual(result.expectedAccounts, [
    { accountId: "fa-1", displayName: "Card ****7890", ownerName: "Member A ****4321", status: "waiting", lastTransactionDate: "2026-02-27" },
  ]);
  const skipped = buildMonthCompleteness("2026-03-01", { ...reviewedCounts, waitingAccountCount: 0, expectedAccounts: [{ ...expectedAccounts[0], status: "skipped" }] });
  assert.equal(buildMcpCompleteness(completenessInputs({ report: skipped })).report.status, "complete");
});

test("completeness lists active members with masked names for manual entry attribution", () => {
  const result = buildMcpCompleteness(completenessInputs());
  assert.deepEqual(result.members, [
    { memberId: ownerA, name: "Member A" },
    { memberId: ownerB, name: "Member B ****4567" },
  ]);
});

test("read tool outputs never carry file, import, external label or title keys", () => {
  const forbidden = new Set(["importId", "importOriginalFilename", "externalAccountLabel", "originalFilename", "storagePath", "fileChecksum", "title"]);
  const outputs = [
    buildMcpAccountFreshness([{ accountId: accountA1, displayName: "A", ownerMemberId: ownerA, ownerName: "Member A", source: "Example Broker" }], snapshots, today),
    portfolio(),
    buildMcpCompleteness(completenessInputs({ investments: buildMcpAccountFreshness([], snapshots, today) })),
  ];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (value && typeof value === "object") {
      for (const [key, nested] of Object.entries(value)) {
        assert.ok(!forbidden.has(key), `unexpected key ${key}`);
        visit(nested);
      }
    }
  };
  outputs.forEach((output) => visit(JSON.parse(JSON.stringify(output))));
});

test("read tool arguments are strict", () => {
  assert.equal(portfolioArgs.safeParse({ accountId: accountA1, extra: true }).success, false);
  assert.equal(portfolioArgs.safeParse({ ownerMemberId: "not-a-uuid" }).success, false);
  assert.equal(portfolioArgs.safeParse({ accountId: accountA1, ownerMemberId: ownerA }).success, true);
  assert.equal(accountsArgs.safeParse({ any: 1 }).success, false);
  assert.equal(accountsArgs.safeParse({}).success, true);
  assert.equal(completenessArgs.safeParse({ month: "2026-13" }).success, false);
  assert.equal(completenessArgs.safeParse({ month: "26-01" }).success, false);
  assert.deepEqual(completenessArgs.parse({}), {});
  assert.equal(resolveCompletenessMonth(completenessArgs.parse({}).month, today), currentMonthString(today).slice(0, 7));
  assert.equal(resolveCompletenessMonth("2026-01", today), "2026-01");
});

test("MCP defaults to Home's UTC current month at a month boundary", () => {
  const lastUtcHourOfNovember = new Date("2026-11-30T23:30:00.000Z");
  assert.equal(currentMonthString(lastUtcHourOfNovember), "2026-11-01");
  assert.equal(resolveCompletenessMonth(undefined, lastUtcHourOfNovember), "2026-11");
});

test("MCP lists all five read tools for a read caller", async () => {
  const handlers = createMcpHandlers({
    authenticate: async () => ({ status: "authenticated", userId: "user-1", clientId: "client-1" }),
    resolveCapabilities: async () => ["read"],
  });
  const response = await handlers.POST(new Request("https://homebooks.example/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer token" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  }));
  const { result } = await response.json();
  assert.deepEqual(
    result.tools.map((tool: { name: string }) => tool.name),
    ["compare_months", "list_report_items", "list_accounts", "get_portfolio", "get_completeness"],
  );
  for (const tool of result.tools) {
    assert.deepEqual(tool.annotations, { readOnlyHint: true, openWorldHint: false });
  }
});
