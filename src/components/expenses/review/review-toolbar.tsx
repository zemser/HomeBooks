import { useEffect, useRef } from "react";

import { MonthPicker } from "@/components/dates/month-picker";
import {
  REVIEW_IMPORT_ALL,
  type ReviewSort,
  type ReviewView,
} from "@/features/expenses/review-filtering";
import type {
  ReviewQueueImportSummary,
  ReviewQueueResponse,
  ReviewQueueSummary,
} from "@/features/expenses/types";

import { ImportScopePicker } from "./review-import-scope-picker";
import { formatReviewImportRange } from "./review-format";
import type { ActiveFilterKey } from "./review-types";

export function ReviewScope({
  scopeRef,
  reviewHero,
  showLifetimeMeter,
  monthScoped,
  activeReviewPercentage,
  activeReviewHandled,
  activeReviewRemaining,
  statementLibrary,
  explicitAllRemaining,
  importFilter,
  summary,
  selectImportForReview,
}: {
  scopeRef: React.RefObject<HTMLElement | null>;
  reviewHero: { title: string; helper: string };
  showLifetimeMeter: boolean;
  monthScoped: boolean;
  activeReviewPercentage: number;
  activeReviewHandled: number;
  activeReviewRemaining: number;
  statementLibrary: ReviewQueueImportSummary[];
  explicitAllRemaining: boolean;
  importFilter: string;
  summary: ReviewQueueSummary;
  selectImportForReview: (importId: string) => void;
}) {
  return (
    <article className="review-scope" ref={scopeRef}>
      <div className="review-scope-identity">
        <h2>{reviewHero.title}</h2>
        <p>{reviewHero.helper}</p>
      </div>
      <div className="review-scope-progress" aria-label="Review progress">
        {showLifetimeMeter ? (
          <div
            className="progress-meter"
            role="progressbar"
            aria-label={monthScoped ? "Month review progress" : "Statement review progress"}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={activeReviewPercentage}
            aria-valuetext={`${activeReviewHandled} handled, ${activeReviewPercentage}% complete`}
          >
            <span
              className="progress-meter-fill"
              style={{ width: `${activeReviewPercentage}%` }}
            />
          </div>
        ) : null}
        <span><strong>{activeReviewRemaining}</strong> remaining</span>
      </div>

      {statementLibrary.length > 0 ? (
        <details className="review-import-switcher">
          <summary>Switch statement</summary>
          <div className="stack compact">
          <button
            className={`activity-row review-import-row ${explicitAllRemaining ? "is-active" : ""}`}
            type="button"
            aria-pressed={explicitAllRemaining}
            onClick={() => selectImportForReview(REVIEW_IMPORT_ALL)}
          >
            <div><strong>All remaining</strong><p>{summary.queueCount} transactions remaining</p></div>
          </button>
          {statementLibrary.map((item) => (
            <button
              className={`activity-row review-import-row ${
                importFilter === item.importId ? "is-active" : ""
              }`}
              type="button"
              aria-pressed={importFilter === item.importId}
              aria-label={
                item.remainingCount > 0
                  ? `Review ${item.originalFilename}, ${item.remainingCount} transactions left`
                  : `Open ${item.originalFilename}, statement complete`
              }
              onClick={() => selectImportForReview(item.importId)}
              key={item.importId}
            >
              <div>
                <strong>{item.originalFilename}</strong>
                <p>
                  {item.sourceName ?? "Unknown source"} · {item.remainingCount} left ·{" "}
                  {item.reviewedCount} handled
                </p>
              </div>
              <div className="activity-meta">
                <span
                  className={`badge ${
                    item.remainingCount === 0
                      ? "badge-success"
                      : item.reviewedCount > 0
                        ? "badge-warning"
                        : "badge-neutral"
                  }`}
                >
                  {item.remainingCount === 0 ? "Complete" : item.reviewedCount > 0 ? "In progress" : "Unstarted"}
                </span>
                <span>{formatReviewImportRange(item)}</span>
              </div>
            </button>
          ))}
          </div>
        </details>
      ) : null}
    </article>
  );
}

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
