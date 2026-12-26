import assert from "node:assert/strict";
import test from "node:test";

import { buildDrafts } from "../../src/components/shared-settlements/settlement-drafts";
import type {
  SharedSettlementItem,
  SharedSettlementsPageData,
} from "../../src/features/shared-settlements/types";

function settlementItem(overrides: Partial<SharedSettlementItem> = {}): SharedSettlementItem {
  return {
    splitRevision: null,
    expenseEventId: "expense-1",
    sourceId: "source-1",
    sourceKind: "imported_transaction",
    sourceType: "transaction",
    title: "Groceries",
    eventDate: "2026-11-02",
    totalAmount: "100.30",
    workspaceCurrency: "ILS",
    category: null,
    payerMemberId: null,
    payerMemberName: null,
    splitState: null,
    shareBreakdown: [],
    settlementImpact: null,
    ...overrides,
  };
}

function pageData(
  memberIds: string[],
  needsSplitSetup: SharedSettlementItem[],
): SharedSettlementsPageData {
  return {
    workspaceCurrency: "ILS",
    activeMembers: memberIds.map((id) => ({ id, displayName: id })),
    isPairwiseReady: memberIds.length === 2,
    blockingReason: null,
    balanceSummary: {
      status: "ready",
      workspaceCurrency: "ILS",
      amount: "0",
      fromMemberId: null,
      fromMemberName: null,
      toMemberId: null,
      toMemberName: null,
      summaryText: "Settled up",
    },
    needsSplitSetup,
    trackedExpenses: [],
    untrackedSettledExpenses: [],
  };
}

test("settlement drafts spread default basis points across every active member", () => {
  const drafts = buildDrafts(pageData(["a", "b", "c"], [settlementItem()]));

  assert.deepEqual(drafts["expense-1"].percentageByMemberId, { a: "3334", b: "3333", c: "3333" });
});

test("settlement drafts keep server share amounts by member without float math", () => {
  const drafts = buildDrafts(
    pageData(
      ["a", "b"],
      [
        settlementItem({
          totalAmount: "0.30",
          shareBreakdown: [
            { memberId: "b", memberName: "b", amount: "0.200000" },
            { memberId: "a", memberName: "a", amount: "0.100000" },
          ],
        }),
      ],
    ),
  );

  assert.deepEqual(drafts["expense-1"].fixedByMemberId, { a: "0.10", b: "0.20" });
});

test("settlement drafts default the whole total to the first member when no shares exist", () => {
  const drafts = buildDrafts(pageData(["a", "b"], [settlementItem({ totalAmount: "100.305" })]));

  assert.deepEqual(drafts["expense-1"].fixedByMemberId, { a: "100.31", b: "0.00" });
  assert.equal(drafts["expense-1"].payerMemberId, "a");
});
