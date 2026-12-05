"use client";

import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  type LabelProps,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type YAxisTickContentProps,
} from "recharts";

import { useReportDrilldown } from "@/features/reporting/report-drilldown";
import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";

export type MonthCategoryChartScope = {
  key: string;
  label: string;
  scope: "personal" | "shared";
};

export type MonthCategoryChartRow = {
  categoryKey: string;
  category: string;
  totalLabel: string;
  selectable: boolean;
  amounts: { scopeKey: string; value: number; label: string }[];
};

const PERSONAL_SCOPE_COLORS = ["var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];
const CATEGORY_LABEL_MAX_LENGTH = 16;

function assignScopeColors(scopes: MonthCategoryChartScope[]) {
  let personalIndex = 0;
  return scopes.map((scope) => {
    if (scope.scope === "shared") return { ...scope, color: "var(--chart-1)" };
    const color = PERSONAL_SCOPE_COLORS[personalIndex % PERSONAL_SCOPE_COLORS.length];
    personalIndex += 1;
    return { ...scope, color };
  });
}

function truncateCategoryLabel(label: string) {
  return label.length > CATEGORY_LABEL_MAX_LENGTH ? `${label.slice(0, CATEGORY_LABEL_MAX_LENGTH - 1)}…` : label;
}

export function MonthCategoryChart({ scopes, rows }: { scopes: MonthCategoryChartScope[]; rows: MonthCategoryChartRow[] }) {
  const { state, select } = useReportDrilldown();
  const prefersReducedMotion = usePrefersReducedMotion();
  const coloredScopes = assignScopeColors(scopes);
  const activeCategoryKey = state.status === "valid" ? state.slice.categoryId : undefined;
  const chartData = rows.map((row) => ({
    categoryKey: row.categoryKey,
    category: row.category,
    totalLabel: row.totalLabel,
    ...Object.fromEntries(coloredScopes.map((scope, index) => [
      `scope${index}`,
      row.amounts.find((amount) => amount.scopeKey === scope.key)?.value ?? 0,
    ])),
  }));
  const lastFilledScopeIndexByRow = rows.map((row) =>
    coloredScopes.reduce(
      (lastIndex, scope, index) => ((row.amounts.find((amount) => amount.scopeKey === scope.key)?.value ?? 0) !== 0 ? index : lastIndex),
      -1,
    ),
  );

  function renderTotalLabel(props: LabelProps, scopeIndex: number) {
    const rowIndex = Number(props.index);
    if (lastFilledScopeIndexByRow[rowIndex] !== scopeIndex) return null;
    const x = Number(props.x) + Number(props.width) + 6;
    const y = Number(props.y) + Number(props.height) / 2;
    return (
      <text x={x} y={y} dominantBaseline="central" fill="var(--text-primary)" fontSize={12}>
        {rows[rowIndex]?.totalLabel}
      </text>
    );
  }

  function selectCategoryAt(index: number) {
    const row = rows[index];
    if (row?.selectable) select({ kind: "expense", categoryId: row.categoryKey }, null);
  }

  return (
    <div className="space-y-3">
      <div
        className="h-72 w-full"
        role="img"
        aria-label="Bar chart of spending by category, split by spending scope. The table below lists the same amounts."
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            accessibilityLayer={false}
            margin={{ top: 4, right: 104, bottom: 4, left: 4 }}
            barCategoryGap="22%"
          >
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="category"
              width={128}
              tickLine={false}
              axisLine={false}
              tick={(tick: YAxisTickContentProps) => (
                <text
                  x={tick.x}
                  y={tick.y}
                  dx={-8}
                  textAnchor="end"
                  dominantBaseline="central"
                  fill="var(--text-muted)"
                  fontSize={12}
                  className={rows[tick.index]?.selectable ? "cursor-pointer" : undefined}
                  onClick={() => selectCategoryAt(tick.index)}
                >
                  {truncateCategoryLabel(String(tick.payload?.value ?? ""))}
                </text>
              )}
            />
            <Tooltip
              cursor={{ fill: "var(--bg-subtle)" }}
              isAnimationActive={!prefersReducedMotion}
              content={({ active, payload }) => {
                const hoveredKey = (payload?.[0]?.payload as { categoryKey?: string } | undefined)?.categoryKey;
                const row = active ? rows.find((item) => item.categoryKey === hoveredKey) : undefined;
                if (!row) return null;
                return (
                  <div className="min-w-48 rounded-lg border border-default bg-surface px-3 py-2 text-xs shadow-popover">
                    <p dir="auto" className="mb-1.5 font-semibold text-primary">{row.category}</p>
                    <ul className="space-y-1">
                      {coloredScopes.map((scope) => {
                        const amount = row.amounts.find((item) => item.scopeKey === scope.key);
                        if (!amount || amount.value === 0) return null;
                        return (
                          <li key={scope.key} className="flex items-center justify-between gap-3">
                            <span className="inline-flex items-center gap-1.5 text-muted">
                              <span className="h-2 w-2 rounded-sm" style={{ background: scope.color }} aria-hidden="true" />
                              <span dir="auto">{scope.label}</span>
                            </span>
                            <span dir="ltr" className="tabular-nums-lining text-primary">{amount.label}</span>
                          </li>
                        );
                      })}
                    </ul>
                    <p className="mt-1.5 flex justify-between gap-3 border-t border-default pt-1.5 font-semibold text-primary">
                      <span>Total</span>
                      <span dir="ltr" className="tabular-nums-lining">{row.totalLabel}</span>
                    </p>
                  </div>
                );
              }}
            />
            {coloredScopes.map((scope, scopeIndex) => (
              <Bar
                key={scope.key}
                dataKey={`scope${scopeIndex}`}
                name={scope.label}
                stackId="scope"
                fill={scope.color}
                className="cursor-pointer"
                isAnimationActive={!prefersReducedMotion}
                onClick={(_bar, index) => selectCategoryAt(index)}
              >
                {chartData.map((row) => (
                  <Cell
                    key={row.categoryKey}
                    fillOpacity={activeCategoryKey && activeCategoryKey !== row.categoryKey ? 0.35 : 1}
                  />
                ))}
                <LabelList dataKey="totalLabel" content={(props) => renderTotalLabel(props, scopeIndex)} />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Spending scopes">
        {coloredScopes.map((scope) => (
          <li key={scope.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: scope.color }} aria-hidden="true" />
            <span dir="auto">{scope.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
