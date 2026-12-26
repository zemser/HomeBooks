"use client";

import { useSearchParamAction } from "@/components/app-shell/use-search-param-action";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import type { ExpensesPageData } from "@/features/expenses/types";

import { AllocationSheet } from "./history/allocation-sheet";
import { ClassificationSheet } from "./history/classification-sheet";
import { DeleteEntryDialog } from "./history/delete-entry-dialog";
import { HistoryFilterBar } from "./history/history-filter-bar";
import { HistoryMonthStepper } from "./history/history-month-stepper";
import { HistoryPagination } from "./history/history-pagination";
import {
  HistoryResultsSummary,
  HistoryReviewNotice,
  HistoryStatusMessages,
} from "./history/history-results-summary";
import { ImportedTransactionsTable } from "./history/imported-transactions-table";
import { ManualEntriesTable } from "./history/manual-entries-table";
import { ManualEntrySheet } from "./history/manual-entry-sheet";
import { useHistoryEditors } from "./history/use-history-editors";
import { useHistoryQuery } from "./history/use-history-query";

type ExpensesPageClientProps = {
  initialData: ExpensesPageData;
};

export function ExpensesPageClient({
  initialData,
}: ExpensesPageClientProps) {
  const query = useHistoryQuery(initialData);
  const editors = useHistoryEditors(query);
  useSearchParamAction("add", "manual", editors.startNewManualEntry);

  return (
    <section
      className="flex flex-col gap-6 motion-safe:*:transition-opacity aria-busy:*:opacity-70"
      aria-busy={query.isLoading}
    >
      <HistoryResultsSummary query={query} />

      <div className="opacity-100!">
        <HistoryMonthStepper query={query} />
      </div>

      <HistoryReviewNotice query={query} />
      <HistoryStatusMessages query={query} editors={editors} />

      <section className="flex flex-col gap-6">
        <ManualEntrySheet query={query} editors={editors} />
        <DeleteEntryDialog editors={editors} />
        <ManualEntriesTable query={query} editors={editors} />
      </section>

      <Card as="article" className="flex min-w-0 flex-col gap-4">
        <div className="space-y-1">
          <CardTitle>Imported from the bank</CardTitle>
          <CardDescription>
            These rows come from statements. Cash and one-off entries stay in the list above,
            then both appear together in Reports.
          </CardDescription>
        </div>

        <HistoryFilterBar query={query} />
        <ImportedTransactionsTable query={query} editors={editors} />
        <HistoryPagination query={query} />
      </Card>

      <ClassificationSheet query={query} editors={editors} />
      <AllocationSheet editors={editors} />
    </section>
  );
}
