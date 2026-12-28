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
    amountVaries: false,
    versions: [{ effectiveStartMonth: "2026-01-01", effectiveEndMonth: null, recurrenceRule: "monthly", amount: "100", currency: "ILS" }],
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
    ruleLines: [],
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
        versions: [{ effectiveStartMonth: "2026-01-01", effectiveEndMonth: "2026-07-01", recurrenceRule: "monthly", amount: "100", currency: "ILS" }],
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
        versions: [{ effectiveStartMonth: "2026-09-01", effectiveEndMonth: null, recurrenceRule: "monthly", amount: "100", currency: "ILS" }],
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
        versions: [{ effectiveStartMonth: "2026-01-01", effectiveEndMonth: month, recurrenceRule: "monthly", amount: "100", currency: "ILS" }],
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
    ruleLines: [],
  });
});

test("a variable rule without an entry waits in a finished month and is due in the current month", () => {
  const salary = rule({ id: "salary", title: "Salary", amountVaries: true, receivedByName: "Member 1" });
  const past = derive({ currentMonth: "2026-10-01", rules: [salary] });
  const current = derive({ rules: [salary], lastEnteredAmounts: new Map([["salary", "1234.500000"]]) });

  assert.equal(past.status, "missing");
  assert.deepEqual(past.missingRuleTitles, ["Salary"]);
  assert.deepEqual(past.ruleLines, [{
    ruleId: "salary",
    title: "Salary",
    ownerName: "Member 1",
    amountVaries: true,
    status: "waiting",
    enteredAmount: null,
    currency: "ILS",
    suggestedAmount: "100",
  }]);
  assert.equal(current.ruleLines[0]?.status, "due");
  assert.equal(current.ruleLines[0]?.suggestedAmount, "1234.500000");
});

test("a variable rule with an entry is complete and shows the entered amount", () => {
  const result = derive({
    currentMonth: "2026-10-01",
    rules: [rule({ amountVaries: true })],
    generatedRows: [generatedRow({ originalAmount: "4321.150000", originalCurrency: "ILS" })],
  });

  assert.equal(result.status, "complete");
  assert.deepEqual(result.missingRuleTitles, []);
  assert.equal(result.ruleLines[0]?.status, "entered");
  assert.equal(result.ruleLines[0]?.enteredAmount, "4321.150000");
});

test("a skipped rule is settled for that month, fixed or variable", () => {
  const result = derive({
    currentMonth: "2026-10-01",
    rules: [rule({ amountVaries: true }), rule({ id: "gym", title: "Gym" })],
    skippedRuleIds: ["rent", "gym"],
  });

  assert.equal(result.status, "complete");
  assert.deepEqual(result.missingRuleTitles, []);
  assert.deepEqual(result.ruleLines.map((line) => [line.ruleId, line.status]), [["rent", "skipped"], ["gym", "skipped"]]);
});

test("a fixed rule with its generated row adds no line", () => {
  const result = derive({ currentMonth: "2026-10-01", rules: [rule()], generatedRows: [generatedRow()] });

  assert.deepEqual(result.ruleLines, []);
});
