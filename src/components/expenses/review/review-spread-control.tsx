"use client";

import { useId, type Dispatch, type SetStateAction } from "react";

import type { AllocationFormState } from "@/components/expenses/allocation-editor";
import { MonthPicker } from "@/components/dates/month-picker";
import { Button } from "@/components/ui/button";
import { FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StatusBanner } from "@/components/ui/status-banner";
import { formatMoneyDisplay } from "@/features/expenses/presentation";
import {
  buildEqualSpread,
  defaultSpreadRange,
  describeSpreadRangeProblem,
  lastDayOfYearMonth,
  summarizeCustomSpread,
  type ReviewSpreadState,
  type SpreadMonth,
} from "@/features/expenses/spread-plan";
import { formatYearMonthLabel } from "@/lib/dates/months";

type CountsInChoice = "this_month" | "spread";

const blockedReasons = {
  waiting_for_rate:
    "You can spread this charge once its exchange rate arrives. If you save it now, use Adjust period in History later.",
  several_marked: "Spreading works on one charge at a time. Clear the other marks to spread this one.",
} as const;

type ReviewSpreadControlProps = {
  state: ReviewSpreadState;
  form: AllocationFormState;
  setForm: Dispatch<SetStateAction<AllocationFormState>>;
  amount: string;
  currency: string;
  direction: string;
  sourceDate: string;
};

function formatSpreadPreview(months: SpreadMonth[], currency: string, direction: string) {
  const groups: Array<{ amount: string; count: number }> = [];
  for (const { amount } of months) {
    const lastGroup = groups[groups.length - 1];
    if (lastGroup?.amount === amount) lastGroup.count += 1;
    else groups.push({ amount, count: 1 });
  }
  return groups
    .map(({ amount, count }) => {
      const formatted = formatMoneyDisplay(amount, currency, direction);
      return count > 1 ? `${formatted} × ${count}` : formatted;
    })
    .join(" + ");
}

function withRange(form: AllocationFormState, startMonth: string, endMonth: string, amount: string) {
  const next = {
    ...form,
    coverageStartDate: startMonth ? `${startMonth}-01` : "",
    coverageEndDate: endMonth ? lastDayOfYearMonth(endMonth) : "",
  };
  if (form.allocationStrategy !== "manual_split") return next;
  return {
    ...next,
    allocations: buildEqualSpread(amount, startMonth, endMonth).map((row) => ({
      reportMonth: row.month,
      allocatedAmount: row.amount,
    })),
  };
}

export function ReviewSpreadControl({ state, form, setForm, amount, currency, direction, sourceDate }: ReviewSpreadControlProps) {
  const fieldId = useId();
  const choice: CountsInChoice = form.reportingMode === "allocated_period" ? "spread" : "this_month";
  const startMonth = form.coverageStartDate.slice(0, 7);
  const endMonth = form.coverageEndDate.slice(0, 7);
  const rangeProblem = describeSpreadRangeProblem(startMonth, endMonth);
  const equalSpread = buildEqualSpread(amount, startMonth, endMonth);
  const isCustom = form.allocationStrategy === "manual_split";
  const customSummary = summarizeCustomSpread(amount, form.allocations);
  const formattedTotal = formatMoneyDisplay(amount, currency, direction);

  function chooseCountsIn(nextChoice: CountsInChoice) {
    setForm((current) => {
      if (nextChoice === "this_month") return { ...current, reportingMode: "payment_date" };
      const currentStart = current.coverageStartDate.slice(0, 7);
      const currentEnd = current.coverageEndDate.slice(0, 7);
      const hasRange = currentStart < currentEnd && !describeSpreadRangeProblem(currentStart, currentEnd);
      const range = hasRange ? { startMonth: currentStart, endMonth: currentEnd } : defaultSpreadRange(sourceDate);
      return withRange({ ...current, reportingMode: "allocated_period" }, range.startMonth, range.endMonth, amount);
    });
  }

  function editAmounts() {
    setForm((current) => ({
      ...current,
      allocationStrategy: "manual_split",
      allocations: equalSpread.map((row) => ({ reportMonth: row.month, allocatedAmount: row.amount })),
    }));
  }

  if (state === "not_counted") {
    return choice === "spread" ? (
      <StatusBanner tone="warning" role="status">
        The months you chose are only used for Personal or Shared. Switch back to keep the spread.
      </StatusBanner>
    ) : null;
  }

  const blockedReason = state === "available" ? null : blockedReasons[state];
  const reasonId = `${fieldId}-reason`;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="text-sm font-medium text-primary" aria-hidden="true">Counts in</span>
        <SegmentedControl
          aria-label="Counts in"
          aria-describedby={blockedReason ? reasonId : undefined}
          size="sm"
          value={choice}
          onChange={chooseCountsIn}
          options={[
            { value: "this_month", label: "This month", disabled: blockedReason !== null && choice === "spread" },
            { value: "spread", label: "Spread over months", disabled: blockedReason !== null },
          ]}
        />
      </div>

      {blockedReason ? <FieldDescription id={reasonId}>{blockedReason}</FieldDescription> : null}

      {choice === "spread" && !blockedReason ? (
        <div className="flex flex-col gap-2.5 rounded-xl border border-default bg-subtle p-3">
          <div className="grid grid-cols-2 gap-3 review-narrow:grid-cols-1">
            <MonthPicker
              density="compact"
              label="First month"
              value={startMonth}
              onChange={(month) => setForm((current) => withRange(current, month, current.coverageEndDate.slice(0, 7), amount))}
            />
            <MonthPicker
              density="compact"
              label="Last month"
              value={endMonth}
              onChange={(month) => setForm((current) => withRange(current, current.coverageStartDate.slice(0, 7), month, amount))}
            />
          </div>

          {rangeProblem ? (
            <StatusBanner tone="warning" role="note">{rangeProblem}</StatusBanner>
          ) : isCustom ? (
            <div className="flex flex-col gap-2">
              <FieldDescription>Enter the amount for each month. They must add up to {formattedTotal}.</FieldDescription>
              {form.allocations.map((row, index) => (
                <div className="grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-3" key={row.reportMonth}>
                  <FieldLabel htmlFor={`${fieldId}-amount-${index}`}>{formatYearMonthLabel(row.reportMonth)}</FieldLabel>
                  <Input
                    id={`${fieldId}-amount-${index}`}
                    inputMode="decimal"
                    value={row.allocatedAmount}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        allocations: current.allocations.map((candidate, candidateIndex) =>
                          candidateIndex === index ? { ...candidate, allocatedAmount: event.target.value } : candidate,
                        ),
                      }))
                    }
                  />
                </div>
              ))}
              {customSummary.matchesTotal ? (
                <FieldDescription aria-live="polite">Adds up to {formattedTotal}.</FieldDescription>
              ) : (
                <StatusBanner tone="warning" role="status">
                  {customSummary.hasInvalidAmount
                    ? "Each month needs a number."
                    : `Entered ${formatMoneyDisplay(customSummary.enteredAmount, currency, direction)} of ${formattedTotal}.`}
                </StatusBanner>
              )}
              <Button
                className="w-fit"
                size="sm"
                variant="ghost"
                onClick={() => setForm((current) => ({ ...current, allocationStrategy: "equal_split" }))}
              >
                Split equally
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-primary tabular-nums" aria-live="polite">
                {formatSpreadPreview(equalSpread, currency, direction)}
              </p>
              <Button size="sm" variant="ghost" className="text-accent-text" onClick={editAmounts}>
                Edit amounts
              </Button>
            </div>
          )}
          <FieldDescription>The payment date stays {sourceDate}. Reports count this charge in the months above.</FieldDescription>
        </div>
      ) : null}
    </div>
  );
}
