import assert from "node:assert/strict";
import test from "node:test";

import { amountStringToMicros, buildEqualMonthlyAllocations } from "../../src/features/expenses/allocation-core";
import {
  buildEqualSpread,
  buildReviewAllocationRequest,
  canSpreadInReview,
  defaultSpreadRange,
  describeSpreadRangeProblem,
  getReviewSpreadState,
  summarizeCustomSpread,
  type SpreadFormState,
} from "../../src/features/expenses/spread-plan";

const spreadForm: SpreadFormState = {
  reportingMode: "allocated_period",
  allocationStrategy: "equal_split",
  coverageStartDate: "2026-08-01",
  coverageEndDate: "2026-09-30",
  allocations: [],
};

test("equal spread preview matches the server split and puts remainders on the earliest months", () => {
  const preview = buildEqualSpread("100", "2026-08", "2026-10");
  assert.deepEqual(preview, [
    { month: "2026-08", amount: "33.333334" },
    { month: "2026-09", amount: "33.333333" },
    { month: "2026-10", amount: "33.333333" },
  ]);

  const server = buildEqualMonthlyAllocations({
    amount: "100",
    coverageStart: new Date("2026-08-01T00:00:00.000Z"),
    coverageEnd: new Date("2026-10-31T00:00:00.000Z"),
  });
  assert.deepEqual(
    preview.map((row) => row.month),
    server.map((row) => row.reportMonth.slice(0, 7)),
  );
  assert.deepEqual(
    preview.map((row) => amountStringToMicros(row.amount)),
    server.map((row) => amountStringToMicros(row.allocatedAmount)),
  );
});

test("an even two-month split previews the same amount twice", () => {
  assert.deepEqual(buildEqualSpread("866.00", "2026-08", "2026-09"), [
    { month: "2026-08", amount: "433.00" },
    { month: "2026-09", amount: "433.00" },
  ]);
});

test("custom amounts must add up to the charge exactly, without float rounding", () => {
  assert.equal(summarizeCustomSpread("0.3", [{ allocatedAmount: "0.1" }, { allocatedAmount: "0.2" }]).matchesTotal, true);
  assert.equal(
    summarizeCustomSpread("100", [
      { allocatedAmount: "33.33" },
      { allocatedAmount: "33.33" },
      { allocatedAmount: "33.33" },
    ]).matchesTotal,
    false,
  );
  assert.equal(
    summarizeCustomSpread("100", [{ allocatedAmount: "99.9999999" }, { allocatedAmount: "0" }]).matchesTotal,
    false,
  );
  assert.deepEqual(summarizeCustomSpread("100", [{ allocatedAmount: "abc" }]), {
    enteredAmount: null,
    matchesTotal: false,
    hasInvalidAmount: true,
  });
});

test("range problems block the preview and the save", () => {
  assert.equal(describeSpreadRangeProblem("2026-09", "2026-08") !== null, true);
  assert.equal(describeSpreadRangeProblem("", "2026-08") !== null, true);
  assert.equal(describeSpreadRangeProblem("2020-01", "2026-08") !== null, true);
  assert.equal(describeSpreadRangeProblem("2026-08", "2026-09"), null);
  assert.deepEqual(buildEqualSpread("100", "2026-09", "2026-08"), []);
});

test("the default spread covers the month before the charge and the charge month", () => {
  assert.deepEqual(defaultSpreadRange("2026-01-15"), { startMonth: "2025-12", endMonth: "2026-01" });
});

test("batch mode and non-reportable charges do not offer the spread", () => {
  const reportable = { classificationType: "shared" as const, isReportableAmount: true };
  assert.equal(canSpreadInReview({ ...reportable, selectedCount: 0 }), true);
  assert.equal(canSpreadInReview({ ...reportable, selectedCount: 1 }), true);
  assert.equal(canSpreadInReview({ ...reportable, selectedCount: 2 }), false);
  assert.equal(canSpreadInReview({ ...reportable, selectedCount: 0, isReportableAmount: false }), false);
  assert.equal(canSpreadInReview({ selectedCount: 0, classificationType: "transfer", isReportableAmount: true }), false);
  assert.equal(canSpreadInReview({ selectedCount: 0, classificationType: "ignore", isReportableAmount: true }), false);
  assert.equal(canSpreadInReview({ selectedCount: 0, classificationType: "", isReportableAmount: true }), false);
});

test("Review offers the spread before a type is picked and says why it is blocked", () => {
  const fresh = { selectedCount: 0, classificationType: "" as const, isReportableAmount: true };
  assert.equal(getReviewSpreadState(fresh), "available");
  assert.equal(getReviewSpreadState({ ...fresh, isReportableAmount: false }), "waiting_for_rate");
  assert.equal(getReviewSpreadState({ ...fresh, selectedCount: 2 }), "several_marked");
  for (const classificationType of ["transfer", "ignore", "income"] as const) {
    assert.equal(getReviewSpreadState({ ...fresh, classificationType }), "not_counted");
  }
});

test("income that is already spread stays editable in Review", () => {
  const income = { selectedCount: 0, classificationType: "income" as const, isReportableAmount: true };
  assert.equal(canSpreadInReview(income), false);
  assert.equal(canSpreadInReview({ ...income, savedReportingMode: "allocated_period" }), true);
});

test("the save request covers whole months for an equal spread and sends rows for custom amounts", () => {
  assert.deepEqual(buildReviewAllocationRequest({ ...spreadForm, coverageEndDate: "2026-02-01" }), {
    reportingMode: "allocated_period",
    allocationStrategy: "equal_split",
    coverageStartDate: "2026-08-01",
    coverageEndDate: "2026-02-28",
    allocations: null,
  });
  assert.deepEqual(
    buildReviewAllocationRequest({
      ...spreadForm,
      allocationStrategy: "manual_split",
      allocations: [{ reportMonth: "2026-08", allocatedAmount: " 40 " }, { reportMonth: "2026-09-01", allocatedAmount: "60" }],
    }).allocations,
    [{ reportMonth: "2026-08", allocatedAmount: "40" }, { reportMonth: "2026-09", allocatedAmount: "60" }],
  );
  assert.deepEqual(buildReviewAllocationRequest({ ...spreadForm, reportingMode: "payment_date" }), {
    reportingMode: "payment_date",
    allocationStrategy: null,
    coverageStartDate: null,
    coverageEndDate: null,
    allocations: null,
  });
});
