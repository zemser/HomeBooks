import assert from "node:assert/strict";
import test from "node:test";

import {
  keepMarkedIds,
  resolveOpenTransactionId,
} from "@/components/expenses/review/review-selection-restore";

const queue = [{ id: "first" }, { id: "second" }, { id: "third" }];

test("late queue data keeps the row the user opened", () => {
  assert.equal(resolveOpenTransactionId("third", { queue }), "third");
  assert.equal(resolveOpenTransactionId("linked", { queue, focusTransaction: { id: "linked" } }), "linked");
  assert.equal(resolveOpenTransactionId("third", { queue, focusTransaction: { id: "linked" } }), "third");
});

test("the selection falls back only when the open row is gone", () => {
  assert.equal(resolveOpenTransactionId("gone", { queue }), "first");
  assert.equal(resolveOpenTransactionId("gone", { queue, focusTransaction: { id: "linked" } }), "linked");
  assert.equal(resolveOpenTransactionId(null, { queue }), "first");
  assert.equal(resolveOpenTransactionId("gone", { queue: [] }), null);
});

test("navigating to another transaction moves the selection", () => {
  assert.equal(resolveOpenTransactionId("third", { queue }, "second"), "second");
});

test("late queue data keeps marked rows that are still waiting", () => {
  assert.deepEqual(keepMarkedIds(["second", "gone", "third"], { queue }), ["second", "third"]);
});
