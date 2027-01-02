import assert from "node:assert/strict";
import test from "node:test";
import Big from "big.js";

import { buildEqualMonthlyAllocations, buildSingleMonthAllocation } from "../../src/features/expenses/allocation-core";
import { compareArgs, itemsArgs, listItems } from "../../src/features/mcp/reports";
import { parseReportExportQuery } from "../../src/features/reporting/export";
import {
  buildMonthCompleteness,
  buildYearReportData,
  normalizeReportingModeInput,
  type MonthlyReportData,
  type MonthlyReportLineItem,
  type YearAggregationRecord,
} from "../../src/features/reporting/monthly-report";
import {
  formatReportingModeLabel,
  getMonthCompletenessNextAction,
  getPendingFxMonthNote,
} from "../../src/features/reporting/presentation";
import { DEFAULT_REPORTING_VIEW_MODE } from "../../src/features/reporting/report-values";
import { source } from "./source-helpers";

test("money totals default to service months and keep payment date as an explicit choice", () => {
  assert.equal(DEFAULT_REPORTING_VIEW_MODE, "allocated_period");
  assert.equal(normalizeReportingModeInput(undefined), "allocated_period");
  assert.equal(normalizeReportingModeInput("unknown"), "allocated_period");
  assert.equal(normalizeReportingModeInput("payment_date"), "payment_date");
  assert.equal(normalizeReportingModeInput("allocated_period"), "allocated_period");
});

test("export defaults to service months when no mode is requested", () => {
  assert.deepEqual(parseReportExportQuery(new URLSearchParams("kind=year_summary&month=2026-04")), {
    ok: true, kind: "year_summary", month: "2026-04", mode: "allocated_period",
  });
  assert.deepEqual(parseReportExportQuery(new URLSearchParams("kind=workbook&mode=payment_date")), {
    ok: true, kind: "workbook", month: undefined, mode: "payment_date",
  });
});

test("MCP report tools default to service months", () => {
  assert.equal(compareArgs.parse({}).mode, "allocated_period");
  assert.equal(itemsArgs.parse({ month: "2026-06" }).mode, "allocated_period");
  assert.equal(itemsArgs.parse({ month: "2026-06", mode: "payment_date" }).mode, "payment_date");
});

test("Home totals and Home report links use the service-month default", async () => {
  const homeService = await source("src/features/home/service.ts");
  assert.match(homeService, /mode: DEFAULT_REPORTING_VIEW_MODE/);
  assert.match(homeService, /reportingMode: report\.summary\.reportingMode/);
  assert.doesNotMatch(homeService, /"payment_date"/);
  const topCategories = await source("src/components/home/home-top-categories.tsx");
  assert.doesNotMatch(topCategories, /payment_date/);
  assert.deepEqual(
    getMonthCompletenessNextAction(buildMonthCompleteness("2026-08-01", {
      importedTransactionCount: 1, reviewedTransactionCount: 1, reportableTransactionCount: 1, excludedTransactionCount: 0, manualEntryCount: 0,
    }), "2026-08-01"),
    { href: "/reports?month=2026-08&mode=allocated_period", label: "View monthly report" },
  );
});

test("mode labels read the service month as the normal view", () => {
  assert.equal(formatReportingModeLabel("allocated_period"), "Service month");
  assert.equal(formatReportingModeLabel("payment_date"), "By payment date");
  assert.match(getPendingFxMonthNote("allocated_period") ?? "", /transaction date/);
  assert.equal(getPendingFxMonthNote("payment_date"), null);
});

function expenseRecord(eventDate: string, amount: string): YearAggregationRecord {
  return {
    eventDate, normalizedAmount: Number(amount), direction: "expense",
    classificationType: "shared", category: "Utilities", categoryId: "utilities", memberId: null,
  };
}

function yearExpenseByMonth(records: YearAggregationRecord[]) {
  const includedMonths = ["2026-08-01", "2026-09-01", "2026-10-01"];
  const report = buildYearReportData({
    year: 2026, workspaceCurrency: "ILS", includedMonths, records, members: [],
    completeness: includedMonths.map((month) => buildMonthCompleteness(month, {
      importedTransactionCount: 1, reviewedTransactionCount: 1, reportableTransactionCount: 1, excludedTransactionCount: 0, manualEntryCount: 0,
    })),
  });
  return Object.fromEntries(report.months.map((month) => [month.month, month.expenseTotal]));
}

test("an unsplit charge counts in the month it was paid", () => {
  const [allocation] = buildSingleMonthAllocation({ amount: "899.40", sourceDate: "2026-09-22" });
  assert.equal(allocation.reportMonth, "2026-09-01");
  assert.deepEqual(yearExpenseByMonth([expenseRecord(allocation.reportMonth, allocation.allocatedAmount)]), {
    "2026-08-01": 0, "2026-09-01": 899.4, "2026-10-01": 0,
  });
});

test("a split charge counts in each covered month and the covered amounts add up to the charge", () => {
  const allocations = buildEqualMonthlyAllocations({
    amount: "866.67",
    coverageStart: new Date("2026-08-01T00:00:00.000Z"),
    coverageEnd: new Date("2026-09-30T00:00:00.000Z"),
  });
  assert.deepEqual(allocations.map((row) => row.reportMonth), ["2026-08-01", "2026-09-01"]);
  const coveredTotal = allocations.reduce((sum, row) => sum.plus(row.allocatedAmount), new Big(0));
  assert.equal(coveredTotal.toFixed(2), "866.67");
  const byMonth = yearExpenseByMonth(allocations.map((row) => expenseRecord(row.reportMonth, row.allocatedAmount)));
  assert.equal(byMonth["2026-08-01"], 433.335);
  assert.equal(byMonth["2026-09-01"], 433.335);
  assert.equal(byMonth["2026-10-01"], 0);
});

test("list_report_items keeps the source record id and source date for service-month rows", () => {
  const lineItem: MonthlyReportLineItem = {
    id: "allocation-1", sourceKind: "imported_transaction", sourceRecordId: "transaction-1",
    sourceEventDate: "2026-10-04", sourceNormalizedAmount: 866.67, title: "Gas bill",
    eventDate: "2026-09-01", direction: "expense", normalizedAmount: 433.335, workspaceCurrency: "ILS",
    classificationType: "shared", category: "Utilities", categoryId: null, memberId: null, memberName: null,
    personalOwnerName: null, paidByName: null, receivedByName: null, fxDetails: null,
  };
  const report = { summary: { workspaceCurrency: "ILS" }, completeness: { month: "2026-09-01" }, lineItems: [lineItem] } as MonthlyReportData;
  const [item] = listItems(report, itemsArgs.parse({ month: "2026-09" })).items;
  assert.equal(item.id, "allocation-1");
  assert.equal(item.date, "2026-09-01");
  assert.equal(item.sourceRecordId, "transaction-1");
  assert.equal(item.sourceDate, "2026-10-04");
  assert.equal(item.historyPath, "/transactions/all?transactionId=transaction-1&month=2026-10");
});
