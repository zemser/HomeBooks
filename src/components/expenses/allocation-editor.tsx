"use client";

import { useId, type Dispatch, type SetStateAction } from "react";

import { DatePicker } from "@/components/dates/date-picker";
import { MonthPicker } from "@/components/dates/month-picker";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBanner } from "@/components/ui/status-banner";
import type { ExpenseAllocationState } from "@/features/expenses/allocation";
import { formatMoneyDisplay } from "@/features/expenses/presentation";

export type AllocationFormState = {
  reportingMode: "payment_date" | "allocated_period";
  allocationStrategy: "equal_split" | "manual_split";
  coverageStartDate: string;
  coverageEndDate: string;
  allocations: Array<{
    reportMonth: string;
    allocatedAmount: string;
  }>;
};

type AllocationEditorProps = {
  form: AllocationFormState;
  setForm: Dispatch<SetStateAction<AllocationFormState>>;
  totalAmount: string;
  currency: string;
  sourceDate: string;
  direction?: string;
  disabled?: boolean;
  isSaving: boolean;
  onSave: () => void;
  saveLabel?: string;
};

export const emptyAllocationForm: AllocationFormState = {
  reportingMode: "payment_date",
  allocationStrategy: "equal_split",
  coverageStartDate: "",
  coverageEndDate: "",
  allocations: [],
};

export function toMonthInputValue(value: string) {
  return value.slice(0, 7);
}

export function addMonthInputValue(value: string) {
  const normalized = value.trim().length === 7 ? `${value.trim()}-01` : value.trim();
  const parsed = new Date(`${normalized}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  const nextMonth = new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth() + 1, 1));
  return `${nextMonth.getUTCFullYear()}-${String(nextMonth.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function createAllocationFormState(input: {
  allocation: ExpenseAllocationState | null;
  sourceDate: string;
  totalAmount: string;
}) {
  const existingRows = input.allocation?.allocations ?? [];

  return {
    reportingMode: input.allocation?.reportingMode ?? "payment_date",
    allocationStrategy:
      input.allocation?.allocationMethod === "manual_split" ? "manual_split" : "equal_split",
    coverageStartDate: input.allocation?.coverageStartDate ?? input.sourceDate,
    coverageEndDate: input.allocation?.coverageEndDate ?? input.sourceDate,
    allocations:
      existingRows.length > 0
        ? existingRows.map((row) => ({
            reportMonth: toMonthInputValue(row.reportMonth),
            allocatedAmount: row.allocatedAmount,
          }))
        : [
            {
              reportMonth: toMonthInputValue(input.sourceDate),
              allocatedAmount: input.totalAmount,
            },
          ],
  } satisfies AllocationFormState;
}

export function AllocationEditor({
  form,
  setForm,
  totalAmount,
  currency,
  sourceDate,
  direction,
  disabled = false,
  isSaving,
  onSave,
  saveLabel = "Save allocation",
}: AllocationEditorProps) {
  const fieldId = useId();
  const manualAllocationTotal = form.allocations.reduce(
    (sum, row) => sum + (Number(row.allocatedAmount) || 0),
    0,
  );
  const sourceTotal = Number(totalAmount);
  const manualAllocationMatchesTotal =
    Math.abs(manualAllocationTotal - sourceTotal) < 0.000001;
  const enteredTotalLabel = `Entered total: ${formatMoneyDisplay(manualAllocationTotal.toFixed(2), currency, direction)}`;

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor={`${fieldId}-reporting-mode`}>Reporting mode</FieldLabel>
        <Select
          id={`${fieldId}-reporting-mode`}
          disabled={disabled}
          value={form.reportingMode}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              reportingMode: event.target.value as "payment_date" | "allocated_period",
            }))
          }
        >
          <option value="payment_date">Payment date</option>
          <option value="allocated_period">Adjusted period</option>
        </Select>
      </Field>

      {form.reportingMode === "allocated_period" ? (
        <>
          <Field>
            <FieldLabel htmlFor={`${fieldId}-strategy`}>Allocation strategy</FieldLabel>
            <Select
              id={`${fieldId}-strategy`}
              disabled={disabled}
              value={form.allocationStrategy}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  allocationStrategy: event.target.value as "equal_split" | "manual_split",
                }))
              }
            >
              <option value="equal_split">Equal split</option>
              <option value="manual_split">Manual split</option>
            </Select>
          </Field>

          {form.allocationStrategy === "equal_split" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <DatePicker
                disabled={disabled}
                label="Coverage start"
                value={form.coverageStartDate}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    coverageStartDate: value,
                  }))
                }
              />
              <DatePicker
                disabled={disabled}
                label="Coverage end"
                value={form.coverageEndDate}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    coverageEndDate: value,
                  }))
                }
              />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <FieldDescription className="min-w-0 flex-1 basis-56">
                  Enter the exact month amounts. They must add up to{" "}
                  {formatMoneyDisplay(totalAmount, currency, direction)}.
                </FieldDescription>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={disabled}
                  onClick={() =>
                    setForm((current) => {
                      const lastMonth =
                        current.allocations[current.allocations.length - 1]?.reportMonth ??
                        toMonthInputValue(sourceDate);

                      return {
                        ...current,
                        allocations: [
                          ...current.allocations,
                          {
                            reportMonth: addMonthInputValue(lastMonth),
                            allocatedAmount: "0.00",
                          },
                        ],
                      };
                    })
                  }
                >
                  Add month row
                </Button>
              </div>

              {form.allocations.map((row, index) => (
                <div
                  className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
                  key={`${row.reportMonth}-${index}`}
                >
                  <MonthPicker
                    density="compact"
                    disabled={disabled}
                    label="Month"
                    value={row.reportMonth}
                    onChange={(value) =>
                      setForm((current) => ({
                        ...current,
                        allocations: current.allocations.map((candidate, candidateIndex) =>
                          candidateIndex === index
                            ? {
                                ...candidate,
                                reportMonth: value,
                              }
                            : candidate,
                        ),
                      }))
                    }
                  />
                  <Field>
                    <FieldLabel htmlFor={`${fieldId}-amount-${index}`}>Amount</FieldLabel>
                    <Input
                      id={`${fieldId}-amount-${index}`}
                      disabled={disabled}
                      inputMode="decimal"
                      value={row.allocatedAmount}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          allocations: current.allocations.map((candidate, candidateIndex) =>
                            candidateIndex === index
                              ? {
                                  ...candidate,
                                  allocatedAmount: event.target.value,
                                }
                              : candidate,
                          ),
                        }))
                      }
                    />
                  </Field>
                  <Button
                    variant="ghost"
                    className="col-span-2 justify-self-start sm:col-span-1"
                    disabled={disabled || form.allocations.length === 1}
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        allocations: current.allocations.filter(
                          (_, candidateIndex) => candidateIndex !== index,
                        ),
                      }))
                    }
                  >
                    Remove row
                  </Button>
                </div>
              ))}

              {manualAllocationMatchesTotal ? (
                <FieldDescription>{enteredTotalLabel}</FieldDescription>
              ) : (
                <StatusBanner tone="warning">{enteredTotalLabel}</StatusBanner>
              )}
            </div>
          )}
        </>
      ) : null}

      <div className="flex justify-end">
        <Button disabled={disabled} loading={isSaving} onClick={onSave}>
          {isSaving ? "Saving..." : saveLabel}
        </Button>
      </div>
    </div>
  );
}
