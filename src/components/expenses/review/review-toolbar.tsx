import { useEffect, useRef } from "react";

import { MonthPicker } from "@/components/dates/month-picker";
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
    <article className="card review-toolbar" aria-label="Review filters">
      <div className="review-toolbar-row">
      <div className="review-view-tabs" role="group" aria-label="Review view">
        {([
          ["all", "All"],
          ["suggested", "Suggested"],
          ["no_suggestion", "No suggestion"],
          ["repeated", "Repeated merchants"],
          ["high_value", "High value"],
        ] as const).map(([value, label]) => (
          <button
            className={view === value ? "is-active" : ""}
            type="button"
            aria-pressed={view === value}
            onClick={() => setView(value)}
            key={value}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="review-toolbar-primary">
        <label className="field review-search-field">
          <span className="sr-only">Search</span>
          <input
            className="input"
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search merchant or description"
          />
        </label>
        <details className="review-filter-disclosure disclosure" ref={filterDisclosureRef}>
          <summary>Filters{advancedFilterCount > 0 ? ` (${advancedFilterCount})` : ""}</summary>
          <div className="review-filter-grid">
            <ImportScopePicker
              imports={availableImports}
              value={importFilter}
              onChange={setImportFilter}
            />
            <MonthPicker
              allowedMonths={availableMonths}
              emptyLabel="All months"
              label="Month"
              value={monthFilter === "all" ? "" : monthFilter}
              onChange={(value) => setMonthFilter(value || "all")}
            />
            <label className="field">
              <span>Account</span>
              <select className="input" value={accountFilter} onChange={(event) => setAccountFilter(event.target.value)}>
                <option value="all">All accounts</option>
                {availableAccounts.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Sort</span>
              <select className="input" value={sort} onChange={(event) => setSort(event.target.value as ReviewSort)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="amount_desc">Amount: high to low</option>
                <option value="amount_asc">Amount: low to high</option>
                <option value="merchant">Merchant A–Z</option>
              </select>
            </label>
          </div>
        </details>
        <button
          className="review-shortcuts-button"
          type="button"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts"
          onClick={() => setIsShortcutHelpOpen(true)}
        >
          ?
        </button>
      </div>
      </div>
      {activeFilterChips.length > 0 ? (
        <div className="review-active-filters" aria-label="Active filters">
          {activeFilterChips.map((chip) => (
            <button
              className="review-filter-chip"
              type="button"
              aria-label={`Remove ${chip.label} filter`}
              onClick={() => clearFilter(chip.key)}
              key={chip.key}
            >
              <span>{chip.label}</span>
              <span aria-hidden="true">×</span>
            </button>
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
    <div className="review-board-status">
      {error ? <p className="status error" role="alert">{error}</p> : null}
      {message ? (
        <div className="status review-status-message" aria-live="polite">
          <span>{message}</span>
          {lastUndo ? <button className="link-button" type="button" disabled={isUndoing} onClick={() => void undoLastClassification()}>{isUndoing ? "Undoing…" : "Undo"}</button> : null}
        </div>
      ) : null}
    </div>
  ) : null;
}
