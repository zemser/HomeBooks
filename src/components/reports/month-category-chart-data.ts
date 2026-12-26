export type MonthCategoryChartScope = {
  key: string;
  label: string;
  scope: "personal" | "shared";
};

export type MonthCategoryChartRow = {
  rowKey: string;
  categoryId: string;
  category: string;
  totalLabel: string;
  selectable: boolean;
  amounts: { scopeKey: string; value: number; label: string }[];
};

export type MonthCategoryChartEntry = {
  rowIndex: number;
  rowKey: string;
  categoryId: string;
  category: string;
  [scopeOrLabelKey: string]: string | number | undefined;
};

export function scopeValueKey(scopeIndex: number) {
  return `scope${scopeIndex}`;
}

export function scopeTotalLabelKey(scopeIndex: number) {
  return `scope${scopeIndex}TotalLabel`;
}

/**
 * The row total is attached to the row's last non-zero scope, so it sits at the end of the
 * stacked bar; the chart reads it from the entry rather than from a label's position.
 */
export function buildMonthCategoryChartData(scopes: Pick<MonthCategoryChartScope, "key">[], rows: MonthCategoryChartRow[]) {
  return rows.map((row, rowIndex): MonthCategoryChartEntry => {
    const values = scopes.map((scope) => row.amounts.find((amount) => amount.scopeKey === scope.key)?.value ?? 0);
    const lastFilledScopeIndex = values.reduce((lastIndex, value, index) => (value !== 0 ? index : lastIndex), -1);
    const entry: MonthCategoryChartEntry = { rowIndex, rowKey: row.rowKey, categoryId: row.categoryId, category: row.category };
    values.forEach((value, scopeIndex) => {
      entry[scopeValueKey(scopeIndex)] = value;
      if (scopeIndex === lastFilledScopeIndex) entry[scopeTotalLabelKey(scopeIndex)] = row.totalLabel;
    });
    return entry;
  });
}
