import { MoneyAmount } from "@/components/ui";
import { cn } from "@/lib/cn";

const CHART_BG_CLASSES = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
  "bg-chart-6",
] as const;

export type SpendingScopeBarItem = {
  key: string;
  label: string;
  expenseTotal: number;
};

export interface SpendingScopeBarProps {
  scopes: readonly SpendingScopeBarItem[];
  currency: string;
  className?: string;
}

export function SpendingScopeBar({
  scopes,
  currency,
  className,
}: SpendingScopeBarProps) {
  const totalPositive = scopes.reduce(
    (sum, scope) => sum + Math.max(0, scope.expenseTotal),
    0,
  );
  const safeTotal = Math.max(0, totalPositive);

  const items = scopes.map((scope, index) => {
    const positiveAmount = Math.max(0, scope.expenseTotal);
    const widthPercent = safeTotal > 0 ? (positiveAmount / safeTotal) * 100 : 0;
    const sharePercent = safeTotal > 0 ? Math.round(widthPercent) : 0;

    return {
      ...scope,
      colorClass: CHART_BG_CLASSES[index % CHART_BG_CLASSES.length],
      positiveAmount,
      widthPercent,
      sharePercent,
    };
  });

  const barAriaLabel =
    safeTotal > 0
      ? `Spending by scope: ${items
          .map((item) => `${item.label} ${item.sharePercent}%`)
          .join(", ")}`
      : "Spending by scope: no recorded spending for this month";

  return (
    <div className={cn("space-y-4", className)}>
      {safeTotal > 0 ? (
        <div
          role="img"
          aria-label={barAriaLabel}
          className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-subtle"
        >
          {items.map((item) =>
            item.positiveAmount > 0 ? (
              <span
                key={item.key}
                aria-hidden="true"
                className={cn(
                  "h-full first:rounded-s-full last:rounded-e-full",
                  item.colorClass,
                )}
                style={{ width: `${item.widthPercent}%` }}
              />
            ) : null,
          )}
        </div>
      ) : (
        <div
          role="img"
          aria-label={barAriaLabel}
          className="h-2.5 w-full overflow-hidden rounded-full bg-subtle"
        />
      )}

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li
            key={item.key}
            className="flex items-center justify-between gap-3 rounded-lg border border-default bg-subtle/40 px-3 py-2.5"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn("h-2.5 w-2.5 shrink-0 rounded-full", item.colorClass)}
                aria-hidden="true"
              />
              <span
                dir="auto"
                className="truncate text-sm font-medium text-primary"
              >
                {item.label}
              </span>
            </div>

            <div className="flex shrink-0 items-baseline gap-2">
              <span
                dir="ltr"
                className="tabular-nums-lining text-xs text-caption"
              >
                {item.sharePercent}%
              </span>
              <MoneyAmount
                amount={item.expenseTotal}
                currency={currency}
                size="sm"
                className="font-semibold text-primary"
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
