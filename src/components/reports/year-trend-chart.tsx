"use client";

import { useRouter } from "next/navigation";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  type XAxisTickContentProps,
  YAxis,
} from "recharts";

import { usePrefersReducedMotion } from "./use-prefers-reduced-motion";

export type YearTrendPoint = {
  month: string;
  shortLabel: string;
  longLabel: string;
  href: string | null;
  income: number | null;
  expense: number | null;
  savings: number | null;
  incomeLabel: string | null;
  expenseLabel: string | null;
  savingsLabel: string | null;
};

const SERIES = [
  { key: "income", label: "Income", color: "var(--chart-1)", shape: "bar" },
  { key: "expense", label: "Total spent", color: "var(--chart-2)", shape: "bar" },
  { key: "savings", label: "Saved", color: "var(--chart-3)", shape: "line" },
] as const;
export function YearTrendChart({ year, points }: { year: number; points: YearTrendPoint[] }) {
  const router = useRouter();
  const prefersReducedMotion = usePrefersReducedMotion();

  function openMonthAt(index: number) {
    const href = points[index]?.href;
    if (href) router.push(href);
  }

  return (
    <div className="space-y-3">
      <div
        className="h-72 w-full"
        role="img"
        aria-label={`Bar chart of income and total spent for each month of ${year}, with a line for savings. The Months table below lists the same amounts.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={points}
            accessibilityLayer={false}
            margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
            barGap={2}
          >
            <CartesianGrid vertical={false} stroke="var(--border-default)" />
            <XAxis
              dataKey="shortLabel"
              interval={0}
              tickLine={false}
              axisLine={false}
              tick={(tick: XAxisTickContentProps) => (
                <text
                  x={tick.x}
                  y={tick.y}
                  dy={12}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize={11}
                  className={points[tick.index]?.href ? "cursor-pointer" : undefined}
                  onClick={() => openMonthAt(tick.index)}
                >
                  {String(tick.payload?.value ?? "")}
                </text>
              )}
            />
            <YAxis hide />
            <ReferenceLine y={0} stroke="var(--border-strong)" />
            <Tooltip
              cursor={{ fill: "var(--bg-subtle)" }}
              isAnimationActive={!prefersReducedMotion}
              content={({ active, payload }) => {
                const point = active ? (payload?.[0]?.payload as YearTrendPoint | undefined) : undefined;
                if (!point) return null;
                return (
                  <div className="min-w-44 rounded-lg border border-default bg-surface px-3 py-2 text-xs shadow-popover">
                    <p className="mb-1.5 font-semibold text-primary">{point.longLabel}</p>
                    {point.incomeLabel === null ? (
                      <p className="text-muted">Not in this report yet</p>
                    ) : (
                      <ul className="space-y-1">
                        {SERIES.map((series) => (
                          <li key={series.key} className="flex items-center justify-between gap-3">
                            <span className="inline-flex items-center gap-1.5 text-muted">
                              <span className="h-2 w-2 rounded-sm" style={{ background: series.color }} aria-hidden="true" />
                              {series.label}
                            </span>
                            <span dir="ltr" className="tabular-nums-lining text-primary">{point[`${series.key}Label`]}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              }}
            />
            {SERIES.filter((series) => series.shape === "bar").map((series) => (
              <Bar
                key={series.key}
                dataKey={series.key}
                name={series.label}
                fill={series.color}
                radius={[3, 3, 0, 0]}
                maxBarSize={18}
                className="cursor-pointer"
                isAnimationActive={!prefersReducedMotion}
                onClick={(_bar, index) => openMonthAt(index)}
              />
            ))}
            <Line
              dataKey="savings"
              name="Saved"
              type="monotone"
              stroke="var(--chart-3)"
              strokeWidth={2}
              dot={{ r: 3, fill: "var(--chart-3)" }}
              connectNulls={false}
              isAnimationActive={!prefersReducedMotion}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Chart series">
        {SERIES.map((series) => (
          <li key={series.key} className="inline-flex items-center gap-1.5">
            <span
              className={series.shape === "line" ? "h-0.5 w-3 rounded-full" : "h-2.5 w-2.5 rounded-sm"}
              style={{ background: series.color }}
              aria-hidden="true"
            />
            {series.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
