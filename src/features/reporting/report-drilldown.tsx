"use client";

import { useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { FilterX, SearchX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard, type KpiCardProps } from "@/components/ui/kpi-card";
import { StatusBanner } from "@/components/ui/status-banner";
import { cn } from "@/lib/cn";
import type { MonthlyReportData } from "./monthly-report";
import {
  getReportSliceAmount, getReportSliceLabel, lineItemMatchesSlice,
  parseReportLineItemSlice, serializeReportLineItemSlice, SLICE_PARAMS,
  type ReportLineItemSlice, type SliceState,
} from "./line-item-slice";
import { formatReportMoney, formatReportMonthLabel, formatReportingModeLabel, getMonthCompletenessProgressCopy } from "./presentation";
import { REPORT_VIEW_CLASS } from "./report-view-class";
import { ReportLineItemsTable } from "./report-line-items-table";

const DrilldownContext = createContext<{
  report: MonthlyReportData;
  state: SliceState;
  select: (slice: ReportLineItemSlice, origin: HTMLButtonElement | null) => void;
  clear: () => void;
  back: () => void;
} | null>(null);

export function useReportDrilldown() {
  const context = useContext(DrilldownContext);
  if (!context) throw new Error("Report drilldown must be inside its provider.");
  return context;
}

export function isReportSliceActive(state: SliceState, slice: ReportLineItemSlice) {
  return state.status === "valid" && serializeReportLineItemSlice(state.slice).toString() === serializeReportLineItemSlice(slice).toString();
}

function focusAndScroll(element: HTMLElement | null) {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: "start", behavior: "instant" });
}

function isReportControlTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("input, select, textarea, [data-report-controls]"));
}

export function ReportDrilldown({ report, children }: { report: MonthlyReportData; children: ReactNode }) {
  const searchParams = useSearchParams();
  const state = parseReportLineItemSlice(new URLSearchParams(searchParams.toString()), report.sliceMetadata);
  const origin = useRef<HTMLButtonElement | null>(null);
  const pendingFocus = useRef(false);
  const canonicalKind = state.status === "valid" ? state.slice.kind : undefined;

  useEffect(() => {
    if (canonicalKind && !searchParams.has("kind")) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("kind", canonicalKind);
      window.history.replaceState(null, "", `?${params}${window.location.hash}`);
    }
    if (pendingFocus.current) {
      pendingFocus.current = false;
      focusAndScroll(document.getElementById("line-items"));
    }
  }, [searchParams, canonicalKind]);

  function writeSlice(slice?: ReportLineItemSlice, focusHeading = true) {
    const params = new URLSearchParams(searchParams.toString());
    SLICE_PARAMS.forEach((key) => params.delete(key));
    serializeReportLineItemSlice(slice).forEach((value, key) => params.set(key, value));
    params.set("view", "month");
    params.set("month", report.summary.selectedMonth.slice(0, 7));
    params.set("mode", report.summary.reportingMode);
    pendingFocus.current = focusHeading;
    window.history.pushState(null, "", `?${params}${focusHeading ? "#line-items" : ""}`);
  }

  function clear() { writeSlice(); }

  return (
    <DrilldownContext.Provider value={{
      report, state, clear,
      select(slice, button) {
        origin.current = button;
        const active = isReportSliceActive(state, slice);
        writeSlice(active ? undefined : slice, !active);
      },
      back() {
        const button = origin.current;
        focusAndScroll(button?.isConnected && button.getClientRects().length ? button : document.getElementById("report-summary"));
      },
    }}>
      <div className={REPORT_VIEW_CLASS} data-testid="reports-content" onKeyDown={(event) => {
        if (event.key === "Escape" && state.status !== "none" && !isReportControlTarget(event.target)) {
          event.preventDefault();
          clear();
        }
      }}>{children}</div>
    </DrilldownContext.Provider>
  );
}

export function ReportSliceControl({ slice, selectable, children, label, className }: {
  slice: ReportLineItemSlice; selectable: boolean; children: ReactNode; label?: string; className?: string;
}) {
  const { state, select } = useReportDrilldown();
  if (!selectable) return <>{children}</>;
  return <button type="button" aria-label={label} aria-pressed={isReportSliceActive(state, slice)}
    className={cn(
      "inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-transparent px-2 py-1 text-start transition-colors hover:border-accent-primary/40 hover:bg-accent-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 aria-pressed:border-accent-primary aria-pressed:bg-accent-soft/60 motion-safe:active:scale-[0.98]",
      className,
    )}
    onClick={(event) => select(slice, event.currentTarget)}>{children}</button>;
}

type ReportSliceKpiCardProps = Pick<KpiCardProps, "label" | "amount" | "currency" | "moneyTone" | "signDisplay" | "tier" | "subtitle" | "badge" | "icon" | "className"> & {
  slice: ReportLineItemSlice;
  selectable: boolean;
};

export function ReportSliceKpiCard({ slice, selectable, ...cardProps }: ReportSliceKpiCardProps) {
  const { state, select } = useReportDrilldown();
  if (!selectable) return <KpiCard {...cardProps} />;
  return <KpiCard {...cardProps} active={isReportSliceActive(state, slice)}
    onClick={(event) => select(slice, event.currentTarget)} />;
}

export function ReportIncludedLineItems() {
  const { report, state, clear, back } = useReportDrilldown();
  const items = state.status === "unavailable" ? [] : state.status === "valid"
    ? report.lineItems.filter((item) => lineItemMatchesSlice(item, state.slice)) : report.lineItems;
  const label = state.status === "valid" ? getReportSliceLabel(state.slice, report.sliceMetadata) : "All items";
  return <Card padding="none" aria-labelledby="line-items" className="overflow-hidden">
    <div className="flex flex-wrap items-start justify-between gap-3 p-5">
      <div className="min-w-0 space-y-1.5">
        <h2 id="line-items" tabIndex={-1} dir="auto" className="scroll-mt-6 text-base font-semibold tracking-[-0.015em] text-primary outline-none">Included line items · {state.status === "unavailable" ? "Unavailable filter" : label}</h2>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted" aria-live="polite">
          {state.status !== "unavailable" ? <span className="tabular-nums-lining">{items.length} item{items.length === 1 ? "" : "s"}{state.status === "valid" ? ` · ${formatReportMoney(getReportSliceAmount(report, state.slice), report.summary.workspaceCurrency)}` : ""}</span> : null}
          {state.status === "valid" ? <Button variant="secondary" size="sm" aria-label={`Clear ${label} filter`} onClick={clear}>
            <FilterX className="h-3.5 w-3.5" aria-hidden="true" />Clear
          </Button> : null}
        </div>
        <p className="text-xs text-caption">{formatReportMonthLabel(report.summary.selectedMonth)} · {formatReportingModeLabel(report.summary.reportingMode)}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={back}>Back to summary</Button>
    </div>
    {report.completeness.status === "in_progress" ? <StatusBanner tone="warning" className="mx-5 mb-4">{getMonthCompletenessProgressCopy(report.completeness)}</StatusBanner> : null}
    <div className="border-t border-default">
      {state.status === "unavailable" ? <EmptyState variant="plain" headingLevel="h3" className="py-8" icon={<FilterX />}
        title="This filter is no longer available"
        actions={<Button variant="secondary" size="sm" onClick={clear}>Show all items</Button>} />
        : items.length === 0 ? <EmptyState variant="plain" headingLevel="h3" className="py-8" icon={<SearchX />}
          title={state.status === "valid" ? "No items in this slice" : "Nothing qualified for reporting in this month yet."} />
          : <ReportLineItemsTable items={items} mode={report.summary.reportingMode} />}
    </div>
  </Card>;
}
