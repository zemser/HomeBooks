import { Search, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

import { MonthPicker } from "@/components/dates/month-picker";
import { Button, buttonVariants } from "@/components/ui/button";
import { cardVariants } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBanner } from "@/components/ui/status-banner";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import type { ReviewSort, ReviewView } from "@/features/expenses/review-filtering";
import type { ReviewQueueResponse } from "@/features/expenses/types";

import { ImportScopePicker } from "./review-import-scope-picker";
import type { ActiveFilterKey } from "./review-types";

export function ReviewToolbar({
  view,
  setView,
  searchQuery,
  setSearchQuery,
  advancedFilterCount,
  availableImports,
  importFilter,
  setImportFilter,
  availableMonths,
  monthFilter,
  setMonthFilter,
  availableAccounts,
  accountFilter,
  setAccountFilter,
  sort,
  setSort,
  setIsShortcutHelpOpen,
  activeFilterChips,
  clearFilter,
}: {
  view: ReviewView;
  setView: (view: ReviewView) => void;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  advancedFilterCount: number;
  availableImports: ReviewQueueResponse["filterOptions"]["imports"];
  importFilter: string;
  setImportFilter: (value: string) => void;
  availableMonths: string[];
  monthFilter: string;
  setMonthFilter: (value: string) => void;
  availableAccounts: ReviewQueueResponse["filterOptions"]["accounts"];
  accountFilter: string;
  setAccountFilter: (value: string) => void;
  sort: ReviewSort;
  setSort: (value: ReviewSort) => void;
  setIsShortcutHelpOpen: (open: boolean) => void;
  activeFilterChips: Array<{ key: ActiveFilterKey; label: string }>;
  clearFilter: (key: ActiveFilterKey) => void;
}) {
  const filterDisclosureRef = useRef<HTMLDetailsElement>(null);
  const accountSelectId = useId();
  const sortSelectId = useId();

  useEffect(() => {
    function closeOnOutsidePointer(event: PointerEvent) {
      const disclosure = filterDisclosureRef.current;
      if (!disclosure?.open || !(event.target instanceof Node)) return;
      if (
        event.target instanceof Element &&
        event.target.closest(".date-picker-popover")
      ) {
        return;
      }
      if (!disclosure.contains(event.target)) disclosure.open = false;
    }

    function closeOnEscape(event: KeyboardEvent) {
      const disclosure = filterDisclosureRef.current;
      if (event.key !== "Escape" || !disclosure?.open) return;
      if (document.querySelector(".date-picker-popover")) return;
      disclosure.open = false;
      disclosure.querySelector<HTMLElement>("summary")?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape, true);
    };
  }, []);

  return (
    <article
      className={cn(
        cardVariants({ padding: "none" }),
        "review-toolbar sticky top-3 z-[8] col-span-2 grid grid-cols-[minmax(0,1fr)] gap-2 px-3.5 py-2.5 in-[.review-workspace-locked]:static review-stacked:static",
      )}
      aria-label="Review filters"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-[0_1_auto] gap-1.5 overflow-x-auto" role="group" aria-label="Review view">
          {([
            ["all", "All"],
            ["suggested", "Suggested"],
            ["no_suggestion", "No suggestion"],
            ["repeated", "Repeated merchants"],
            ["high_value", "High value"],
          ] as const).map(([value, label]) => (
            <Button
              className={cn(
                "shrink-0 rounded-full border",
                view === value ? "border-accent-primary" : "border-default",
              )}
              variant={view === value ? "soft" : "secondary"}
              size="sm"
              aria-pressed={view === value}
              onClick={() => setView(value)}
              key={value}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex min-w-[min(100%,16rem)] flex-[1_1_16rem] items-center gap-3 review-narrow:grid review-narrow:grid-cols-[minmax(0,1fr)]">
          <label className="block min-w-0 flex-[1_1_24rem]">
            <span className="sr-only">Search</span>
            <Input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search merchant or description"
              leadingIcon={<Search />}
              wrapperClassName="w-full"
            />
          </label>
          <details className="review-filter-disclosure group/filters relative flex-none review-narrow:static" ref={filterDisclosureRef}>
            <summary
              className={cn(
                buttonVariants({ variant: "secondary" }),
                "list-none whitespace-nowrap marker:hidden [&::-webkit-details-marker]:hidden group-open/filters:border-accent-primary/30 group-open/filters:bg-accent-soft",
              )}
            >
              Filters{advancedFilterCount > 0 ? ` (${advancedFilterCount})` : ""}
            </summary>
            <div className="review-filter-grid absolute end-0 top-[calc(100%+0.5rem)] z-20 grid w-[min(38rem,calc(100vw-4rem))] grid-cols-2 items-start gap-3 rounded-xl border border-default bg-surface p-4 shadow-popover review-stacked:w-[min(38rem,calc(100vw-3rem))] review-narrow:static review-narrow:mt-2 review-narrow:w-auto review-narrow:grid-cols-1 review-narrow:shadow-none">
              <ImportScopePicker
                imports={availableImports}
                value={importFilter}
                onChange={setImportFilter}
              />
              <MonthPicker
                density="compact"
                allowedMonths={availableMonths}
                emptyLabel="All months"
                label="Month"
                value={monthFilter === "all" ? "" : monthFilter}
                onChange={(value) => setMonthFilter(value || "all")}
              />
              <Field className="min-w-0">
                <FieldLabel htmlFor={accountSelectId}>Account</FieldLabel>
                <Select id={accountSelectId} value={accountFilter} onChange={(event) => setAccountFilter(event.target.value)}>
                  <option value="all">All accounts</option>
                  {availableAccounts.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
                </Select>
              </Field>
              <Field className="min-w-0">
                <FieldLabel htmlFor={sortSelectId}>Sort</FieldLabel>
                <Select id={sortSelectId} value={sort} onChange={(event) => setSort(event.target.value as ReviewSort)}>
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="amount_desc">Amount: high to low</option>
                  <option value="amount_asc">Amount: low to high</option>
                  <option value="merchant">Merchant A–Z</option>
                </Select>
              </Field>
            </div>
          </details>
          <Tooltip content="Keyboard shortcuts">
            <Button
              className="shrink-0 rounded-full text-muted"
              variant="ghost"
              size="icon"
              aria-label="Keyboard shortcuts"
              onClick={() => setIsShortcutHelpOpen(true)}
            >
              ?
            </Button>
          </Tooltip>
        </div>
      </div>
      {activeFilterChips.length > 0 ? (
        <div className="flex flex-wrap gap-2" aria-label="Active filters">
          {activeFilterChips.map((chip) => (
            <Button
              className="h-7 max-w-full rounded-full border border-accent-primary/20 px-2.5"
              variant="soft"
              size="sm"
              aria-label={`Remove ${chip.label} filter`}
              onClick={() => clearFilter(chip.key)}
              key={chip.key}
            >
              <span className="truncate">{chip.label}</span>
              <X className="h-3 w-3 shrink-0" aria-hidden="true" />
            </Button>
          ))}
        </div>
      ) : null}
    </article>
  );
}

export function ReviewBoardStatus({
  error,
  message,
  lastUndo,
  isUndoing,
  undoLastClassification,
}: {
  error: string | null;
  message: string | null;
  lastUndo: { batchId: string; label: string } | null;
  isUndoing: boolean;
  undoLastClassification: () => Promise<void>;
}) {
  return error || message ? (
    <div className="review-board-status col-span-2 grid min-w-0 gap-2">
      {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}
      {message ? (
        <StatusBanner
          tone="positive"
          role="presentation"
          action={
            lastUndo ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={isUndoing}
                onClick={() => void undoLastClassification()}
              >
                {isUndoing ? "Undoing…" : "Undo"}
              </Button>
            ) : undefined
          }
        >
          <span role="status">{message}</span>
        </StatusBanner>
      ) : null}
    </div>
  ) : null;
}
