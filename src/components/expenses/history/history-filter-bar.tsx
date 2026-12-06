import { HISTORY_ACCOUNT_ALL } from "@/features/expenses/history-query";
import type { ExpensesPageData } from "@/features/expenses/types";

import type { ReviewStatusFilter } from "./history-types";

export function HistoryFilterBar({
  searchQuery,
  setSearchQuery,
  accountFilter,
  setAccountFilter,
  availableAccounts,
  reviewStatusFilter,
  setReviewStatusFilter,
  visibleCount,
  filteredCount,
  scopeLabel,
  filtersActive,
  onClearFilters,
}: {
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  accountFilter: string;
  setAccountFilter: (value: string) => void;
  availableAccounts: ExpensesPageData["filterOptions"]["accounts"];
  reviewStatusFilter: ReviewStatusFilter;
  setReviewStatusFilter: (value: ReviewStatusFilter) => void;
  visibleCount: number;
  filteredCount: number;
  scopeLabel: string;
  filtersActive: boolean;
  onClearFilters: () => void;
}) {
  return (
    <div className="stack compact">
      <div className="history-filter-row">
        <label className="field history-search-field">
          <span>Search</span>
          <input
            className="input"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Merchant, description, account, or file"
          />
        </label>
        <label className="field">
          <span>Account</span>
          <select
            className="input"
            value={accountFilter}
            onChange={(event) => setAccountFilter(event.target.value)}
          >
            <option value={HISTORY_ACCOUNT_ALL}>All accounts</option>
            {availableAccounts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Review status</span>
          <select
            className="input"
            value={reviewStatusFilter}
            onChange={(event) =>
              setReviewStatusFilter(event.target.value as ReviewStatusFilter)
            }
          >
            <option value="all">All rows</option>
            <option value="needs_review">Needs review</option>
            <option value="reviewed">Reviewed</option>
            <option value="automatic">Automatically classified</option>
          </select>
        </label>
      </div>

      <div className="page-actions">
        <p className="helper-text">
          Showing {visibleCount} of {filteredCount} imported
          transaction{filteredCount === 1 ? "" : "s"} in {scopeLabel}.
        </p>
        {filtersActive ? (
          <button className="link-button" type="button" onClick={onClearFilters}>
            Clear filters
          </button>
        ) : null}
      </div>
    </div>
  );
}
