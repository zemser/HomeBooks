import { Search } from "lucide-react";
import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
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
  const fieldId = useId();

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Field>
          <FieldLabel htmlFor={`${fieldId}-search`}>Search</FieldLabel>
          <Input
            id={`${fieldId}-search`}
            leadingIcon={<Search />}
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Merchant, description, account, or file"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${fieldId}-account`}>Account</FieldLabel>
          <Select
            id={`${fieldId}-account`}
            value={accountFilter}
            onChange={(event) => setAccountFilter(event.target.value)}
          >
            <option value={HISTORY_ACCOUNT_ALL}>All accounts</option>
            {availableAccounts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${fieldId}-review-status`}>Review status</FieldLabel>
          <Select
            id={`${fieldId}-review-status`}
            value={reviewStatusFilter}
            onChange={(event) =>
              setReviewStatusFilter(event.target.value as ReviewStatusFilter)
            }
          >
            <option value="all">All rows</option>
            <option value="needs_review">Needs review</option>
            <option value="reviewed">Reviewed</option>
            <option value="automatic">Automatically classified</option>
          </Select>
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldDescription>
          Showing {visibleCount} of {filteredCount} imported
          transaction{filteredCount === 1 ? "" : "s"} in {scopeLabel}.
        </FieldDescription>
        {filtersActive ? (
          <Button variant="ghost" size="sm" onClick={onClearFilters}>
            Clear filters
          </Button>
        ) : null}
      </div>
    </div>
  );
}
