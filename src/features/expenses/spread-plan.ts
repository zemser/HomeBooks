import {
  amountStringToMicros,
  buildEqualMonthlyAllocations,
  microsToAmountString,
  type ReportingMode,
} from "@/features/expenses/allocation-core";
import type { ClassificationType } from "@/features/expenses/constants";
import { shiftYearMonth } from "@/lib/dates/months";

export const MAX_SPREAD_MONTHS = 36;

export type SpreadFormState = {
  reportingMode: ReportingMode;
  allocationStrategy: "equal_split" | "manual_split";
  coverageStartDate: string;
  coverageEndDate: string;
  allocations: Array<{ reportMonth: string; allocatedAmount: string }>;
};

export type ReviewAllocationRequest = {
  reportingMode: ReportingMode;
  allocationStrategy: "equal_split" | "manual_split" | null;
  coverageStartDate: string | null;
  coverageEndDate: string | null;
  allocations: Array<{ reportMonth: string; allocatedAmount: string }> | null;
};

export type SpreadMonth = { month: string; amount: string };

const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

type ReviewSpreadInput = {
  selectedCount: number;
  classificationType: ClassificationType | "";
  isReportableAmount: boolean;
  savedReportingMode?: ReportingMode | null;
};

export type ReviewSpreadState = "available" | "waiting_for_rate" | "several_marked" | "not_counted";

// An income that is already spread stays editable, so its saved months are never stranded.
export function getReviewSpreadState(input: ReviewSpreadInput): ReviewSpreadState {
  const { classificationType, savedReportingMode } = input;
  if (
    classificationType === "transfer" ||
    classificationType === "ignore" ||
    (classificationType === "income" && savedReportingMode !== "allocated_period")
  ) {
    return "not_counted";
  }
  if (input.selectedCount >= 2) return "several_marked";
  if (!input.isReportableAmount) return "waiting_for_rate";
  return "available";
}

export function canSpreadInReview(input: ReviewSpreadInput) {
  return input.classificationType !== "" && getReviewSpreadState(input) === "available";
}

export function lastDayOfYearMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0));
  return lastDay.toISOString().slice(0, 10);
}

export function listSpreadMonths(startMonth: string, endMonth: string) {
  if (!YEAR_MONTH_PATTERN.test(startMonth) || !YEAR_MONTH_PATTERN.test(endMonth) || startMonth > endMonth) {
    return [];
  }

  const months: string[] = [];
  for (let month = startMonth; month <= endMonth && months.length <= MAX_SPREAD_MONTHS; month = shiftYearMonth(month, 1)) {
    months.push(month);
  }
  return months;
}

export function describeSpreadRangeProblem(startMonth: string, endMonth: string) {
  if (!YEAR_MONTH_PATTERN.test(startMonth) || !YEAR_MONTH_PATTERN.test(endMonth)) {
    return "Choose the first and last month this charge covers.";
  }
  if (startMonth > endMonth) {
    return "The last month must be the same as or after the first month.";
  }
  if (listSpreadMonths(startMonth, endMonth).length > MAX_SPREAD_MONTHS) {
    return `Spread over at most ${MAX_SPREAD_MONTHS} months.`;
  }
  return null;
}

export function formatEditableAmount(amount: string) {
  const micros = amountStringToMicros(amount);
  const [whole, fraction] = microsToAmountString(micros).split(".");
  const trimmedFraction = fraction.replace(/0+$/, "").padEnd(2, "0");
  return `${whole}.${trimmedFraction}`;
}

export function buildEqualSpread(amount: string, startMonth: string, endMonth: string): SpreadMonth[] {
  if (describeSpreadRangeProblem(startMonth, endMonth)) {
    return [];
  }

  return buildEqualMonthlyAllocations({
    amount,
    coverageStart: new Date(`${startMonth}-01T00:00:00.000Z`),
    coverageEnd: new Date(`${lastDayOfYearMonth(endMonth)}T00:00:00.000Z`),
  }).map((allocation) => ({
    month: allocation.reportMonth.slice(0, 7),
    amount: formatEditableAmount(allocation.allocatedAmount),
  }));
}

export function summarizeCustomSpread(amount: string, rows: ReadonlyArray<{ allocatedAmount: string }>) {
  const targetMicros = amountStringToMicros(amount);
  let enteredMicros = 0n;

  for (const row of rows) {
    try {
      enteredMicros += amountStringToMicros(row.allocatedAmount);
    } catch {
      return { enteredAmount: null, matchesTotal: false, hasInvalidAmount: true };
    }
  }

  return {
    enteredAmount: formatEditableAmount(microsToAmountString(enteredMicros)),
    matchesTotal: enteredMicros === targetMicros,
    hasInvalidAmount: false,
  };
}

export function defaultSpreadRange(sourceDate: string) {
  const sourceMonth = sourceDate.slice(0, 7);
  return { startMonth: shiftYearMonth(sourceMonth, -1), endMonth: sourceMonth };
}

export function buildReviewAllocationRequest(form: SpreadFormState): ReviewAllocationRequest {
  if (form.reportingMode === "payment_date") {
    return {
      reportingMode: "payment_date",
      allocationStrategy: null,
      coverageStartDate: null,
      coverageEndDate: null,
      allocations: null,
    };
  }

  if (form.allocationStrategy === "manual_split") {
    return {
      reportingMode: "allocated_period",
      allocationStrategy: "manual_split",
      coverageStartDate: null,
      coverageEndDate: null,
      allocations: form.allocations.map((row) => ({
        reportMonth: row.reportMonth.slice(0, 7),
        allocatedAmount: row.allocatedAmount.trim(),
      })),
    };
  }

  return {
    reportingMode: "allocated_period",
    allocationStrategy: "equal_split",
    coverageStartDate: `${form.coverageStartDate.slice(0, 7)}-01`,
    coverageEndDate: lastDayOfYearMonth(form.coverageEndDate.slice(0, 7)),
    allocations: null,
  };
}
