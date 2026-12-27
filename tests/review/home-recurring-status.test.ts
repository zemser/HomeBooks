import assert from "node:assert/strict";
import test from "node:test";

import { deriveRecurringMonthStatus } from "../../src/features/home/recurring-status";

const month = "2026-08-01";

type StatusInput = Parameters<typeof deriveRecurringMonthStatus>[0];
type Rule = StatusInput["rules"][number];
type GeneratedRow = StatusInput["generatedRows"][number];

function rule(overrides: Partial<Rule> = {}): Rule {
  return {
    id: "rent",
    title: "Rent",
    active: true,
    versions: [{ effectiveStartMonth: "2026-01-01", effectiveEndMonth: null, recurrenceRule: "monthly" }],
    ...overrides,
  };
}

function generatedRow(overrides: Partial<GeneratedRow> = {}): GeneratedRow {
  return { sourceId: "rent", valuationState: "converted", ...overrides };
}

function derive(input: Partial<StatusInput> = {}) {
  return deriveRecurringMonthStatus({
    month,
    currentMonth: month,
    rules: [],
    generatedRows: [],
    ...input,
  });
}

test("a workspace without recurring rules has nothing to add", () => {
  assert.deepEqual(derive(), {
    month,
    monthTiming: "current",
    status: "none",
    expectedRuleCount: 0,
    missingRuleTitles: [],
    pendingFxCount: 0,
  });
});

test("an inactive rule is not expected for the month", () => {
  const result = derive({ rules: [rule({ active: false })] });

  assert.equal(result.status, "none");
  assert.equal(result.expectedRuleCount, 0);
});

test("a version that ended before the month is not expected", () => {
  const result = derive({
    rules: [
      rule({
        versions: [{ effectiveStartMonth: "2026-01-01", effectiveEndMonth: "2026-07-01", recurrenceRule: "monthly" }],
      }),
    ],
  });

  assert.equal(result.status, "none");
  assert.equal(result.expectedRuleCount, 0);
});

test("a version that starts after the month is not expected", () => {
  const result = derive({
    rules: [
      rule({
        versions: [{ effectiveStartMonth: "2026-09-01", effectiveEndMonth: null, recurrenceRule: "monthly" }],
      }),
    ],
  });

  assert.equal(result.status, "none");
  assert.equal(result.expectedRuleCount, 0);
});

test("a version ending in the month still covers it", () => {
  const result = derive({
    rules: [
      rule({
        versions: [{ effectiveStartMonth: "2026-01-01", effectiveEndMonth: month, recurrenceRule: "monthly" }],
      }),
    ],
    generatedRows: [generatedRow()],
  });

  assert.equal(result.status, "complete");
  assert.equal(result.expectedRuleCount, 1);
});

test("an expected rule without a row in the current month is missing", () => {
  const result = derive({ rules: [rule(), rule({ id: "gym", title: "חדר כושר" })], generatedRows: [generatedRow()] });

  assert.equal(result.status, "missing");
  assert.equal(result.monthTiming, "current");
  assert.equal(result.expectedRuleCount, 2);
  assert.deepEqual(result.missingRuleTitles, ["חדר כושר"]);
});

test("an expected rule without a row in a past month is missing for that past month", () => {
  const result = derive({ currentMonth: "2026-10-01", rules: [rule()] });

  assert.equal(result.status, "missing");
  assert.equal(result.monthTiming, "past");
  assert.deepEqual(result.missingRuleTitles, ["Rent"]);
});

test("a future month is not due yet, even without rows", () => {
  const result = derive({ currentMonth: "2026-07-01", rules: [rule()] });

  assert.equal(result.status, "upcoming");
  assert.equal(result.monthTiming, "future");
  assert.equal(result.expectedRuleCount, 1);
  assert.deepEqual(result.missingRuleTitles, []);
});

test("a future month without expected rules has no recurring rules", () => {
  const result = derive({ currentMonth: "2026-07-01", rules: [rule({ active: false })] });

  assert.equal(result.status, "none");
  assert.equal(result.monthTiming, "future");
});

test("a generated row awaiting FX conversion is pending", () => {
  const result = derive({ rules: [rule()], generatedRows: [generatedRow({ valuationState: "pending" })] });

  assert.equal(result.status, "pending_fx");
  assert.equal(result.pendingFxCount, 1);
  assert.deepEqual(result.missingRuleTitles, []);
});

test("missing rows take priority over pending FX", () => {
  const result = derive({
    rules: [rule(), rule({ id: "gym", title: "Gym" })],
    generatedRows: [generatedRow({ valuationState: "pending" })],
  });

  assert.equal(result.status, "missing");
  assert.equal(result.pendingFxCount, 1);
  assert.deepEqual(result.missingRuleTitles, ["Gym"]);
});

test("every expected rule with a valued row is complete", () => {
  const result = derive({
    rules: [rule(), rule({ id: "salary", title: "Salary" }), rule({ id: "old", active: false })],
    generatedRows: [generatedRow(), generatedRow({ sourceId: "salary" })],
  });

  assert.deepEqual(result, {
    month,
    monthTiming: "current",
    status: "complete",
    expectedRuleCount: 2,
    missingRuleTitles: [],
    pendingFxCount: 0,
  });
});
