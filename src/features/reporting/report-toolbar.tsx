"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useOptimistic, useTransition, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Download } from "lucide-react";

import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPopover,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MonthStepper } from "@/components/ui/month-stepper";
import { SegmentedLinkControl } from "@/components/ui/segmented-link-control";
import { latestNavigableYearMonth, localYearMonth } from "@/lib/dates/months";
import { SLICE_PARAMS } from "./line-item-slice";
import type { ReportingViewMode } from "./monthly-report";

export type ReportsView = "month" | "year";

type ReportTarget = { view: ReportsView; month: string; mode: ReportingViewMode };

/** Dims the report sections while the toolbar's URL transition is pending. */
export const REPORT_VIEW_CLASS =
  "flex flex-col gap-6 [&>*]:transition-opacity [&>*]:duration-150 motion-reduce:[&>*]:transition-none [&:has(>[data-report-controls][aria-busy=true])>:not([data-report-controls])]:opacity-70";

const VIEW_OPTIONS: { value: ReportsView; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
];

const MODE_OPTIONS: { value: ReportingViewMode; label: string }[] = [
  { value: "payment_date", label: "Payment date" },
  { value: "allocated_period", label: "Adjusted period" },
];

const YEAR_STEP_BUTTON_CLASS =
  "inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center text-muted transition-colors hover:bg-subtle hover:text-primary outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted";

/** Past years always load in full; the current year loads through this month. */
function throughMonthForYear(year: number) {
  const current = localYearMonth();
  return year < Number(current.slice(0, 4)) ? `${year}-12` : current;
}

export function ReportToolbar({ view, month, mode, children, actions }: {
  view: ReportsView;
  month: string;
  mode: ReportingViewMode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useOptimistic<ReportTarget>({ view, month: month.slice(0, 7), mode });

  // Slices come from the live URL, including unavailable ones, so a month or
  // mode change never silently broadens a requested filter.
  function hrefFor(next: ReportTarget) {
    const params = new URLSearchParams({ view: next.view, month: next.month, mode: next.mode });
    if (next.view === "month" && view === "month") {
      SLICE_PARAMS.forEach((key) => searchParams.getAll(key).forEach((value) => params.append(key, value)));
    }
    return `/reports?${params}`;
  }

  function go(change: Partial<ReportTarget>) {
    const next = { ...target, ...change };
    startTransition(() => {
      setTarget(next);
      router.push(hrefFor(next), { scroll: false });
    });
  }

  return (
    <Card aria-busy={isPending} data-report-controls="" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedLinkControl
          aria-label="Report view"
          value={target.view}
          onSelect={(next) => go({ view: next })}
          options={VIEW_OPTIONS.map((option) => ({ ...option, href: hrefFor({ ...target, view: option.value }) }))}
        />
        {target.view === "month"
          ? <MonthStepper
              label="Report month"
              value={target.month}
              max={latestNavigableYearMonth(target.month)}
              isPending={isPending}
              onChange={(next) => go({ month: next })}
            />
          : <YearStepper
              year={Number(target.month.slice(0, 4))}
              onChange={(year) => go({ month: throughMonthForYear(year) })}
            />}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">{children}</div>
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedLinkControl
            aria-label="Reporting mode"
            value={target.mode}
            onSelect={(next) => go({ mode: next })}
            options={MODE_OPTIONS.map((option) => ({ ...option, href: hrefFor({ ...target, mode: option.value }) }))}
          />
          {actions}
        </div>
      </div>
    </Card>
  );
}

function YearStepper({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  return (
    <div
      role="group"
      aria-label="Year"
      className="inline-flex items-center overflow-hidden rounded-lg border border-default bg-surface shadow-card"
    >
      <button
        type="button"
        aria-label="Previous year"
        className={YEAR_STEP_BUTTON_CLASS}
        onClick={() => onChange(year - 1)}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <span
        className="inline-flex h-9 min-w-24 items-center justify-center border-x border-default px-3 text-sm font-medium text-primary tabular-nums-lining"
        aria-live="polite"
        aria-atomic="true"
      >
        {year}
      </span>
      <button
        type="button"
        aria-label="Next year"
        className={YEAR_STEP_BUTTON_CLASS}
        disabled={year >= Number(localYearMonth().slice(0, 4))}
        onClick={() => onChange(year + 1)}
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ReportDownloadMenu({ items }: { items: { label: string; href: string }[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="h-9">
        <Download className="h-4 w-4 text-muted" aria-hidden="true" />
        Download
        <ChevronDown className="h-4 w-4 text-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPopover className="min-w-56">
        <DropdownMenuContent aria-label="Download year report">
          {items.map((item) => (
            <DropdownMenuItem key={item.href} id={item.href} href={item.href} className="min-h-11">
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenuPopover>
    </DropdownMenu>
  );
}
