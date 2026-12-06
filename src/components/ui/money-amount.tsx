import type * as React from "react";

import { cn } from "@/lib/cn";
import { formatMoneyNumber, formatMoneyWithCurrency } from "@/lib/money/format";

export type MoneyTone = "neutral" | "positive" | "negative" | "muted" | "auto";
export type ResolvedMoneyTone = Exclude<MoneyTone, "auto">;
export type MoneySize = "sm" | "md" | "lg" | "xl";

const MONEY_LOCALE = "en";

const wholeMoneyFormat = new Intl.NumberFormat(MONEY_LOCALE, {
  maximumFractionDigits: 0,
  useGrouping: true,
});

const signedWholeMoneyFormat = new Intl.NumberFormat(MONEY_LOCALE, {
  maximumFractionDigits: 0,
  useGrouping: true,
  signDisplay: "exceptZero",
});

const TONE_CLASSES: Record<ResolvedMoneyTone, string> = {
  neutral: "text-primary",
  positive: "text-status-positive",
  negative: "text-status-negative",
  muted: "text-muted",
};

const SIZE_CLASSES: Record<MoneySize, string> = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-lg font-semibold",
  xl: "text-2xl font-semibold tracking-[-0.025em]",
};

export function resolveMoneyTone(
  amount: number,
  tone: MoneyTone = "neutral",
): ResolvedMoneyTone {
  if (tone === "auto") {
    if (amount > 0) {
      return "positive";
    }
    if (amount < 0) {
      return "negative";
    }
    return "neutral";
  }

  return tone;
}

function formatNumericPart(
  amount: number,
  options?: { signDisplay?: "auto" | "exceptZero"; whole?: boolean },
): string {
  if (options?.whole) {
    return options.signDisplay === "exceptZero"
      ? signedWholeMoneyFormat.format(amount)
      : wholeMoneyFormat.format(amount);
  }

  return formatMoneyNumber(amount, { signDisplay: options?.signDisplay });
}

export function formatMoneyDisplayValue(
  amount: number,
  currency?: string,
  options?: { signDisplay?: "auto" | "exceptZero"; whole?: boolean },
): string {
  if (options?.whole) {
    const numberPart = formatNumericPart(amount, options);
    return currency ? `${numberPart} ${currency}` : numberPart;
  }

  return currency
    ? formatMoneyWithCurrency(amount, currency, {
        signDisplay: options?.signDisplay,
      })
    : formatMoneyNumber(amount, { signDisplay: options?.signDisplay });
}

export interface MoneyAmountProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  amount?: number | null;
  currency?: string;
  formatted?: string;
  tone?: MoneyTone;
  signDisplay?: "auto" | "exceptZero";
  whole?: boolean;
  size?: MoneySize;
  fallback?: string;
}

export function MoneyAmount({
  amount,
  currency,
  formatted,
  tone = "neutral",
  signDisplay = "auto",
  whole = false,
  size,
  fallback = "-",
  className,
  ...props
}: MoneyAmountProps) {
  const hasFiniteAmount = typeof amount === "number" && Number.isFinite(amount);
  const resolvedTone: ResolvedMoneyTone = hasFiniteAmount
    ? resolveMoneyTone(amount, tone)
    : tone === "auto"
      ? "muted"
      : tone;

  const toneClass = TONE_CLASSES[resolvedTone];
  const sizeClass = size ? SIZE_CLASSES[size] : undefined;

  if (formatted !== undefined) {
    return (
      <span
        dir="ltr"
        className={cn(
          "tabular-nums-lining inline-flex items-baseline gap-1",
          toneClass,
          sizeClass,
          className,
        )}
        {...props}
      >
        {formatted}
      </span>
    );
  }

  if (!hasFiniteAmount) {
    return (
      <span
        dir="ltr"
        className={cn(
          "tabular-nums-lining inline-flex items-baseline gap-1 text-muted",
          sizeClass,
          className,
        )}
        {...props}
      >
        {fallback}
      </span>
    );
  }

  const numberPart = formatNumericPart(amount, { signDisplay, whole });
  const currencyToneClass =
    resolvedTone === "positive" || resolvedTone === "negative"
      ? "text-current"
      : "text-muted";

  return (
    <span
      dir="ltr"
      className={cn(
        "tabular-nums-lining inline-flex items-baseline gap-1",
        toneClass,
        sizeClass,
        className,
      )}
      {...props}
    >
      <span>{numberPart}</span>
      {currency ? (
        <span
          className={cn(
            "text-[0.72em] font-medium tracking-[0.01em]",
            currencyToneClass,
          )}
        >
          {currency}
        </span>
      ) : null}
    </span>
  );
}
