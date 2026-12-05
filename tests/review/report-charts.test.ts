import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMonthCategoryChartData,
  scopeTotalLabelKey,
  scopeValueKey,
  type MonthCategoryChartRow,
} from "../../src/components/reports/month-category-chart-data";
import { buildMonthCategoryChartRows } from "../../src/components/reports/month-category-chart-rows";

const scopes = [{ key: "personal:dev" }, { key: "personal:noa" }, { key: "shared" }];

function chartRow(categoryId: string, totalLabel: string, values: number[]): MonthCategoryChartRow {
  return {
    rowKey: categoryId,
    categoryId,
    category: categoryId,
    totalLabel,
    selectable: true,
    amounts: values.map((value, index) => ({ scopeKey: scopes[index].key, value, label: `${value} ILS` })),
  };
}

test("month chart totals follow each row's last non-zero scope even after zero-width segments", () => {
  const entries = buildMonthCategoryChartData(scopes, [
    chartRow("utilities", "769.00 ILS", [0, 0, 769]),
    chartRow("dining", "96.00 ILS", [0, 96, 0]),
    chartRow("entertainment", "54.90 ILS", [0, 54.9, 0]),
    chartRow("groceries", "534.20 ILS", [20, 0, 514.2]),
  ]);

  assert.deepEqual(entries.map((entry) => entry.rowIndex), [0, 1, 2, 3]);
  assert.deepEqual(
    entries.map((entry) => scopes.map((_, scopeIndex) => entry[scopeTotalLabelKey(scopeIndex)])),
    [
      [undefined, undefined, "769.00 ILS"],
      [undefined, "96.00 ILS", undefined],
      [undefined, "54.90 ILS", undefined],
      [undefined, undefined, "534.20 ILS"],
    ],
  );
  assert.deepEqual(scopes.map((_, scopeIndex) => entries[1][scopeValueKey(scopeIndex)]), [0, 96, 0]);
});

test("different uncategorised rows keep distinct chart keys but share the uncategorized filter", () => {
  const uncategorisedRow = (category: string, amount: number) => ({
    categoryId: null,
    category,
    expenseTotal: amount,
    itemCount: 1,
    amounts: [{ scope: "shared" as const, memberId: null, amount, itemCount: 1 }],
  });
  const rows = buildMonthCategoryChartRows({
    spendingScopes: [{ key: "shared", scope: "shared", memberId: null, label: "Shared", expenseTotal: 150, itemCount: 2 }],
    categoryScopeBreakdown: [uncategorisedRow("Imported without category", 100), uncategorisedRow("Legacy label", 50)],
  }, "ILS");
  const entries = buildMonthCategoryChartData([{ key: "shared" }], rows);

  assert.notEqual(rows[0].rowKey, rows[1].rowKey);
  assert.deepEqual(rows.map((row) => row.categoryId), ["uncategorized", "uncategorized"]);
  assert.deepEqual(entries.map((entry) => [entry.rowKey, entry.category]), rows.map((row) => [row.rowKey, row.category]));
});

test("month chart rows with no spending carry no total label", () => {
  const [entry] = buildMonthCategoryChartData(scopes, [chartRow("empty", "0.00 ILS", [0, 0, 0])]);
  assert.deepEqual(scopes.map((_, scopeIndex) => entry[scopeTotalLabelKey(scopeIndex)]), [undefined, undefined, undefined]);
});
