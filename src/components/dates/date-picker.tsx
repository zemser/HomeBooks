"use client";

import { parseDate } from "@internationalized/date";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "react-aria-components/Button";
import {
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
} from "react-aria-components/Calendar";
import { DateInput, DateSegment } from "react-aria-components/DateField";
import { DatePicker as AriaDatePicker } from "react-aria-components/DatePicker";
import { Dialog } from "react-aria-components/Dialog";
import { Group } from "react-aria-components/Group";
import { Heading } from "react-aria-components/Heading";
import { I18nProvider } from "react-aria-components/I18nProvider";
import { Label } from "react-aria-components/Label";
import { Popover } from "react-aria-components/Popover";

import {
  PICKER_FIELD_GROUP_CLASS,
  PICKER_FIELD_LABEL_CLASS,
  PICKER_HEADING_CLASS,
  PICKER_POPOVER_CLASS,
  PICKER_STEP_CLASS,
} from "./picker-styles";

const DATE_FIELD_CLASS =
  "flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border border-default bg-surface pe-1 ps-3 text-sm text-primary transition-colors data-[focus-within]:border-accent-primary data-[focus-within]:ring-2 data-[focus-within]:ring-accent-primary/35 data-[disabled]:opacity-50";

const DATE_SEGMENT_CLASS =
  "rounded px-0.5 tabular-nums-lining outline-none data-[type=literal]:px-0 data-[type=literal]:text-muted data-[placeholder]:text-muted data-[focused]:bg-accent-primary data-[focused]:text-accent-on-primary";

const DATE_DAY_CLASS =
  "flex h-9 cursor-pointer items-center justify-center rounded-lg text-sm outline-none data-[hovered]:bg-subtle data-[today]:ring-1 data-[today]:ring-inset data-[today]:ring-accent-primary data-[selected]:bg-accent-primary data-[selected]:font-semibold data-[selected]:text-accent-on-primary data-[focus-visible]:ring-2 data-[focus-visible]:ring-accent-primary data-[outside-month]:hidden data-[disabled]:cursor-default data-[disabled]:opacity-40";

/** Date-only values never pass through a local-time JavaScript Date. */
export function DatePicker({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <I18nProvider locale="en-GB">
      <AriaDatePicker
        className={PICKER_FIELD_GROUP_CLASS.compact}
        value={value ? parseDate(value) : null}
        onChange={(date) => onChange(date?.toString() ?? "")}
        isDisabled={disabled}
      >
        <Label className={PICKER_FIELD_LABEL_CLASS.compact}>{label}</Label>
        <Group className={DATE_FIELD_CLASS}>
          <DateInput className="flex items-center">
            {(segment) => (
              <DateSegment segment={segment} className={DATE_SEGMENT_CLASS} />
            )}
          </DateInput>
          <Button
            className={PICKER_STEP_CLASS}
            aria-label={`Choose ${label.toLowerCase()}`}
          >
            <CalendarIcon className="h-4 w-4 text-muted" aria-hidden="true" />
          </Button>
        </Group>
        <Popover
          className={PICKER_POPOVER_CLASS}
          placement="bottom start"
          offset={8}
        >
          <Dialog className="outline-none" aria-label={label}>
            <Calendar>
              <div className="mb-3 flex items-center justify-between gap-2">
                <Button
                  slot="previous"
                  className={PICKER_STEP_CLASS}
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Heading className={PICKER_HEADING_CLASS} />
                <Button
                  slot="next"
                  className={PICKER_STEP_CLASS}
                  aria-label="Next month"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              <CalendarGrid className="w-full border-separate border-spacing-0.5 [&_td]:p-0">
                <CalendarGridHeader>
                  {(day) => (
                    <CalendarHeaderCell className="pb-1.5 text-center text-xs font-medium text-muted">
                      {day}
                    </CalendarHeaderCell>
                  )}
                </CalendarGridHeader>
                <CalendarGridBody>
                  {(date) => (
                    <CalendarCell date={date} className={DATE_DAY_CLASS} />
                  )}
                </CalendarGridBody>
              </CalendarGrid>
            </Calendar>
          </Dialog>
        </Popover>
      </AriaDatePicker>
    </I18nProvider>
  );
}
