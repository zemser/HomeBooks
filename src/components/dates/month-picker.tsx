"use client";

import { useState } from "react";
import { CalendarDate } from "@internationalized/date";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "react-aria-components/Button";
import { Dialog, DialogTrigger } from "react-aria-components/Dialog";
import { ListBox, ListBoxItem } from "react-aria-components/ListBox";
import { Popover } from "react-aria-components/Popover";

import { cn } from "@/lib/cn";
import { formatYearMonthLabel, localYearMonth } from "@/lib/dates/months";

import {
  PICKER_FIELD_GROUP_CLASS,
  PICKER_FIELD_HEIGHT_CLASS,
  PICKER_FIELD_LABEL_CLASS,
  PICKER_FIELD_TRIGGER_CLASS,
  PICKER_HEADING_CLASS,
  PICKER_POPOVER_CLASS,
  PICKER_STEP_CLASS,
} from "./picker-styles";

const MONTH_OPTION_CLASS =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-lg text-sm outline-none data-[hovered]:bg-subtle data-[selected]:bg-accent-primary data-[selected]:font-semibold data-[selected]:text-accent-on-primary data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent-primary data-[focus-visible]:ring-offset-1 data-[focus-visible]:ring-offset-surface data-[disabled]:cursor-default data-[disabled]:opacity-40 data-[disabled]:hover:bg-transparent";

const MONTH_CLEAR_CLASS =
  "mt-2 flex min-h-9 w-full cursor-pointer items-center justify-center rounded-lg text-sm outline-none data-[hovered]:bg-subtle aria-pressed:bg-accent-primary aria-pressed:font-semibold aria-pressed:text-accent-on-primary data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent-primary data-[focus-visible]:ring-offset-1 data-[focus-visible]:ring-offset-surface";

type MonthPickerProps = {
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  min?: string;
  max?: string;
  /** When set, only these YYYY-MM values can be chosen. */
  allowedMonths?: readonly string[];
  /** Label for clearing the value, such as "All months". */
  emptyLabel?: string;
  disabled?: boolean;
  hideLabel?: boolean;
  triggerLabel?: string;
  triggerClassName?: string;
  /** `legacy` matches the 0.85rem-padded inputs on pages not yet moved to the UI primitives. */
  density?: keyof typeof PICKER_FIELD_HEIGHT_CLASS;
};

/** Month-only UI. The form/API boundary remains a YYYY-MM string. */
export function MonthPicker({
  label,
  value,
  defaultValue = "",
  onChange,
  name,
  min,
  max,
  allowedMonths,
  emptyLabel,
  disabled,
  hideLabel = false,
  triggerLabel,
  triggerClassName,
  density = "legacy",
}: MonthPickerProps) {
  const [internalValue, setInternalValue] = useState(defaultValue);
  const selected = value ?? internalValue;
  const [isOpen, setIsOpen] = useState(false);
  const allowedList = allowedMonths ? [...allowedMonths].sort() : null;
  const allowedSet = allowedList ? new Set(allowedList) : null;
  const allowedMin = allowedList?.[0];
  const allowedMax = allowedList?.[allowedList.length - 1];
  const allowedMinYear = allowedMin ? Number(allowedMin.slice(0, 4)) : null;
  const allowedMaxYear = allowedMax ? Number(allowedMax.slice(0, 4)) : null;
  const boundedYear = Number(localYearMonth().slice(0, 4));
  const minYear = Math.max(
    min ? Number(min.slice(0, 4)) : 1,
    allowedMinYear ?? (allowedList ? boundedYear : 1),
  );
  const maxYear = Math.min(
    max ? Number(max.slice(0, 4)) : 9999,
    allowedMaxYear ?? (allowedList ? minYear : 9999),
  );
  const [year, setYear] = useState(
    Number((selected || allowedMax || min || max || "2000").slice(0, 4)),
  );
  const caption =
    triggerLabel ??
    (selected
      ? formatYearMonthLabel(selected)
      : (emptyLabel ?? "Choose month"));
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new CalendarDate(year, index + 1, 1);
    const id = date.toString().slice(0, 7);
    return {
      id,
      label: formatYearMonthLabel(id),
      short: new Intl.DateTimeFormat("en", {
        month: "short",
        timeZone: "UTC",
      }).format(date.toDate("UTC")),
    };
  });

  function selectMonth(next: string) {
    if ((min && next < min) || (max && next > max) || disabled) return;
    if (allowedSet && !allowedSet.has(next)) return;
    setInternalValue(next);
    onChange?.(next);
    setIsOpen(false);
  }

  function clearMonth() {
    if (disabled) return;
    setInternalValue("");
    onChange?.("");
    setIsOpen(false);
  }

  return (
    <div className={hideLabel ? undefined : PICKER_FIELD_GROUP_CLASS[density]}>
      {!hideLabel && <span className={PICKER_FIELD_LABEL_CLASS[density]}>{label}</span>}
      {name && (
        <input type="hidden" name={name} value={selected} disabled={disabled} />
      )}
      <DialogTrigger
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (open) {
            const initial =
              selected || defaultValue || allowedMax || localYearMonth();
            setYear(
              Math.min(maxYear, Math.max(minYear, Number(initial.slice(0, 4)))),
            );
          }
          setIsOpen(open);
        }}
      >
        <Button
          type="button"
          className={triggerClassName ?? cn(PICKER_FIELD_TRIGGER_CLASS, PICKER_FIELD_HEIGHT_CLASS[density])}
          aria-label={`${label}, ${caption}`}
          isDisabled={disabled}
        >
          <span>{caption}</span>
          {!hideLabel && (
            <Calendar className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
          )}
        </Button>
        <Popover
          className={PICKER_POPOVER_CLASS}
          placement="bottom start"
          offset={8}
        >
          <Dialog aria-label={label} className="outline-none">
            <div className="mb-3 flex items-center justify-between gap-2">
              <Button
                className={PICKER_STEP_CLASS}
                aria-label="Previous year"
                isDisabled={year <= minYear}
                onPress={() => setYear((current) => current - 1)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <span
                data-date-picker-year=""
                className={PICKER_HEADING_CLASS}
                aria-live="polite"
                aria-atomic="true"
              >
                {year}
              </span>
              <Button
                className={PICKER_STEP_CLASS}
                aria-label="Next year"
                isDisabled={year >= maxYear}
                onPress={() => setYear((current) => current + 1)}
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <ListBox
              aria-label={`Months in ${year}`}
              className="grid grid-cols-3 gap-1 outline-none"
              layout="grid"
              selectionMode="single"
              selectionBehavior="toggle"
              selectedKeys={selected ? [selected] : []}
              disabledKeys={months
                .filter(
                  ({ id }) =>
                    (min && id < min) ||
                    (max && id > max) ||
                    (allowedSet != null && !allowedSet.has(id)),
                )
                .map(({ id }) => id)}
              autoFocus={!emptyLabel || Boolean(selected)}
              items={months}
              onSelectionChange={(keys) => {
                if (keys !== "all")
                  selectMonth(String([...keys][0] ?? selected));
              }}
            >
              {(month) => (
                <ListBoxItem
                  id={month.id}
                  textValue={month.label}
                  aria-label={month.label}
                  className={MONTH_OPTION_CLASS}
                >
                  {month.short}
                </ListBoxItem>
              )}
            </ListBox>
            {emptyLabel ? (
              <Button
                className={MONTH_CLEAR_CLASS}
                aria-pressed={!selected}
                autoFocus={!selected}
                onPress={clearMonth}
              >
                {emptyLabel}
              </Button>
            ) : null}
          </Dialog>
        </Popover>
      </DialogTrigger>
    </div>
  );
}
