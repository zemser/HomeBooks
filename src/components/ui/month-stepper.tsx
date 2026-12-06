"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { MonthPicker } from "@/components/dates/month-picker";
import { cn } from "@/lib/cn";
import { formatYearMonthLabel, shiftYearMonth } from "@/lib/dates/months";

export type MonthStepperBoundsInput = {
  value: string;
  min?: string;
  max?: string;
  allowedMonths?: readonly string[];
};

export type MonthStepperBounds = {
  normalizedValue: string;
  normalizedMin: string | undefined;
  effectiveMax: string | undefined;
  sortedAllowed: string[] | undefined;
  prevTarget: string | null;
  nextTarget: string | null;
};

function normalizeYearMonth(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, 7) : undefined;
}

export function computeMonthStepperBounds({
  value,
  min,
  max,
  allowedMonths,
}: MonthStepperBoundsInput): MonthStepperBounds {
  const normalizedValue = normalizeYearMonth(value) ?? "";
  const normalizedMin = normalizeYearMonth(min);
  const normalizedMax = normalizeYearMonth(max);

  const sortedAllowed = allowedMonths
    ? [
        ...new Set(
          allowedMonths
            .map((item) => normalizeYearMonth(item))
            .filter((item): item is string => Boolean(item)),
        ),
      ].sort()
    : undefined;

  const effectiveMax =
    normalizedMax ??
    (sortedAllowed && sortedAllowed.length > 0
      ? sortedAllowed[sortedAllowed.length - 1]
      : undefined);

  let prevTarget: string | null = null;
  let nextTarget: string | null = null;

  if (normalizedValue) {
    if (sortedAllowed) {
      for (let i = sortedAllowed.length - 1; i >= 0; i -= 1) {
        const candidate = sortedAllowed[i];
        if (
          candidate.localeCompare(normalizedValue) < 0 &&
          (!normalizedMin || candidate.localeCompare(normalizedMin) >= 0) &&
          (!effectiveMax || candidate.localeCompare(effectiveMax) <= 0)
        ) {
          prevTarget = candidate;
          break;
        }
      }
      for (const candidate of sortedAllowed) {
        if (
          candidate.localeCompare(normalizedValue) > 0 &&
          (!normalizedMin || candidate.localeCompare(normalizedMin) >= 0) &&
          (!effectiveMax || candidate.localeCompare(effectiveMax) <= 0)
        ) {
          nextTarget = candidate;
          break;
        }
      }
    } else {
      const prevCandidate = shiftYearMonth(normalizedValue, -1);
      if (
        (!normalizedMin ||
          (normalizedValue.localeCompare(normalizedMin) > 0 &&
            prevCandidate.localeCompare(normalizedMin) >= 0)) &&
        (!effectiveMax || prevCandidate.localeCompare(effectiveMax) <= 0)
      ) {
        prevTarget = prevCandidate;
      }

      const nextCandidate = shiftYearMonth(normalizedValue, 1);
      if (
        (!effectiveMax ||
          (normalizedValue.localeCompare(effectiveMax) < 0 &&
            nextCandidate.localeCompare(effectiveMax) <= 0)) &&
        (!normalizedMin || nextCandidate.localeCompare(normalizedMin) >= 0)
      ) {
        nextTarget = nextCandidate;
      }
    }
  }

  return {
    normalizedValue,
    normalizedMin,
    effectiveMax,
    sortedAllowed,
    prevTarget,
    nextTarget,
  };
}

export type MonthStepperProps = {
  /** Selected month in YYYY-MM format, or empty string for all months. */
  value: string;
  onChange: (nextMonth: string) => void;
  label?: string;
  min?: string;
  max?: string;
  allowedMonths?: readonly string[];
  allowAll?: boolean;
  allLabel?: string;
  /** Name for the month picker button and dialog; defaults to `label`. */
  pickerLabel?: string;
  /** While all months are shown, the "all" toggle becomes this action. */
  returnToLatest?: { label: string; month: string };
  isPending?: boolean;
  className?: string;
};

const STEP_BUTTON_CLASS =
  "inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center text-muted transition-colors hover:bg-subtle hover:text-primary outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted";

export function MonthStepper({
  value,
  onChange,
  label = "Month",
  min,
  max,
  allowedMonths,
  allowAll = false,
  allLabel = "All months",
  pickerLabel,
  returnToLatest,
  isPending = false,
  className,
}: MonthStepperProps) {
  const {
    normalizedValue,
    normalizedMin,
    effectiveMax,
    sortedAllowed,
    prevTarget,
    nextTarget,
  } = computeMonthStepperBounds({ value, min, max, allowedMonths });

  const triggerLabel = normalizedValue
    ? formatYearMonthLabel(normalizedValue)
    : allLabel;
  const showingAllMonths = allowAll && !normalizedValue;
  const hiddenStepProps = showingAllMonths
    ? ({ "aria-hidden": true, tabIndex: -1 } as const)
    : {};
  const hiddenStepClass = showingAllMonths && "invisible pointer-events-none";

  return (
    <div
      role="group"
      aria-label={label}
      aria-busy={isPending || undefined}
      className={cn("inline-flex flex-wrap items-center gap-2", className)}
    >
      <div className="inline-flex items-center overflow-hidden rounded-lg border border-default bg-surface shadow-card">
        <button
          type="button"
          aria-label="Previous month"
          disabled={!prevTarget}
          onClick={() => {
            if (prevTarget) onChange(prevTarget);
          }}
          className={cn(STEP_BUTTON_CLASS, "border-r border-default", hiddenStepClass)}
          {...hiddenStepProps}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <MonthPicker
          label={pickerLabel ?? label}
          hideLabel
          defaultValue={effectiveMax}
          value={normalizedValue}
          min={normalizedMin}
          max={effectiveMax}
          allowedMonths={sortedAllowed}
          emptyLabel={allowAll ? allLabel : undefined}
          triggerLabel={triggerLabel}
          triggerClassName="inline-flex h-9 min-w-36 cursor-pointer items-center justify-center whitespace-nowrap bg-transparent px-3 text-sm font-medium text-primary tabular-nums-lining transition-colors hover:bg-subtle outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50"
          onChange={onChange}
        />

        <button
          type="button"
          aria-label="Next month"
          disabled={!nextTarget}
          onClick={() => {
            if (nextTarget) onChange(nextTarget);
          }}
          className={cn(STEP_BUTTON_CLASS, "border-l border-default", hiddenStepClass)}
          {...hiddenStepProps}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {allowAll ? (
        <button
          type="button"
          aria-pressed={returnToLatest ? undefined : !normalizedValue}
          onClick={() => {
            if (returnToLatest && showingAllMonths) onChange(returnToLatest.month);
            else if (normalizedValue) onChange("");
          }}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center rounded-lg border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50",
            !normalizedValue && !returnToLatest
              ? "border-accent-primary/30 bg-accent-soft text-accent-text"
              : "border-default bg-surface text-muted hover:bg-subtle hover:text-primary",
          )}
        >
          {returnToLatest && showingAllMonths ? returnToLatest.label : allLabel}
        </button>
      ) : null}
    </div>
  );
}
