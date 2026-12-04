import { MoneyAmount } from "@/components/ui/money-amount";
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

export type SpendingScopeBreakdownItem = SpendingScopeBarItem & {
  colorClass: (typeof CHART_BG_CLASSES)[number];
  positiveAmount: number;
  widthPercent: number;
  sharePercent: number;
  isNetCredit: boolean;
};

export type SpendingScopeBreakdown = {
  totalPositive: number;
  hasNetCredit: boolean;
  barAriaLabel: string;
  items: SpendingScopeBreakdownItem[];
};

export interface SpendingScopeBarProps {
  scopes: readonly SpendingScopeBarItem[];
  currency: string;
  className?: string;
}

export function computeSpendingScopeBreakdown(
  scopes: readonly SpendingScopeBarItem[],
): SpendingScopeBreakdown {
  const totalPositive = scopes.reduce(
    (sum, scope) => sum + Math.max(0, scope.expenseTotal),
    0,
  );
  const safeTotal = Math.max(0, totalPositive);

  const items: SpendingScopeBreakdownItem[] = scopes.map((scope, index) => {
    const positiveAmount = Math.max(0, scope.expenseTotal);
    const widthPercent = safeTotal > 0 ? (positiveAmount / safeTotal) * 100 : 0;

    return {
      ...scope,
      colorClass: CHART_BG_CLASSES[index % CHART_BG_CLASSES.length],
      positiveAmount,
      widthPercent,
      sharePercent: safeTotal > 0 ? Math.floor(widthPercent) : 0,
      isNetCredit: scope.expenseTotal < 0,
    };
  });

  if (safeTotal > 0) {
    const floorSum = items.reduce((sum, item) => sum + item.sharePercent, 0);
    const remainderCount = Math.max(0, 100 - floorSum);

    const rankedPositiveIndices = items
      .map((item, index) => ({
        index,
        positiveAmount: item.positiveAmount,
        remainder: item.widthPercent - item.sharePercent,
      }))
      .filter((entry) => entry.positiveAmount > 0)
      .sort((left, right) => {
        if (right.remainder !== left.remainder) {
          return right.remainder - left.remainder;
        }
        if (right.positiveAmount !== left.positiveAmount) {
          return right.positiveAmount - left.positiveAmount;
        }
        return left.index - right.index;
      });

    for (let i = 0; i < remainderCount && i < rankedPositiveIndices.length; i += 1) {
      items[rankedPositiveIndices[i].index].sharePercent += 1;
    }
  }

  const hasNetCredit = items.some((item) => item.isNetCredit);
  const barAriaLabel =
    safeTotal > 0
      ? `Spending by scope: ${items
          .map((item) =>
            item.isNetCredit
              ? `${item.label} net credit`
              : `${item.label} ${item.sharePercent}%`,
          )
          .join(", ")}`
      : hasNetCredit
        ? `Spending by scope: net credits recorded (${items
            .filter((item) => item.isNetCredit)
            .map((item) => item.label)
            .join(", ")})`
        : "Spending by scope: no recorded spending for this month";

  return {
    totalPositive: safeTotal,
    hasNetCredit,
    barAriaLabel,
    items,
  };
}

export function SpendingScopeBar({
  scopes,
  currency,
  className,
}: SpendingScopeBarProps) {
  const { totalPositive, barAriaLabel, items } =
    computeSpendingScopeBreakdown(scopes);

  return (
    <div className={cn("space-y-4", className)}>
      {totalPositive > 0 ? (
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

      <ul
        className={cn(
          "grid gap-3",
          items.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3",
        )}
      >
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
              {item.isNetCredit ? (
                <span className="text-xs text-caption">Net credit</span>
              ) : (
                <span
                  dir="ltr"
                  className="tabular-nums-lining text-xs text-caption"
                >
                  {item.sharePercent}%
                </span>
              )}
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
