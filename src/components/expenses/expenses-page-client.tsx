"use client";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import {
  historyMonthIsUnscoped,
  isHistoryAccountAll,
  shouldShowHistoryManuals,
} from "@/features/expenses/history-query";
import type { ExpensesPageData } from "@/features/expenses/types";
import { formatYearMonthLabel } from "@/lib/dates/months";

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
  const {
    transactions,
    oneTimeManualEntries,
    members,
    categories,
    categoryCatalog,
    pagination,
    filterOptions,
    scope,
    setPage,
    searchQuery,
    setSearchQuery,
    reviewStatusFilter,
    setReviewStatusFilter,
    monthFilter,
    accountFilter,
    setAccountFilter,
    selectedManualEntryId,
    setSelectedManualEntryId,
    selectedTransactionId,
    isLoading,
    error,
    changeHistoryMonth,
    clearHistoryFilters,
  } = query;
  const {
    selectedManualEntry,
    selectedTransaction,
    deleteConfirmationEntry,
    setDeleteConfirmationId,
    manualEntryForm,
    setManualEntryForm,
    manualEntryAllocationForm,
    setManualEntryAllocationForm,
    transactionAllocationForm,
    setTransactionAllocationForm,
    classificationForm,
    setClassificationForm,
    isManualEntryModalOpen,
    setIsManualEntryModalOpen,
    isAllocationModalOpen,
    setIsAllocationModalOpen,
    isClassificationModalOpen,
    setIsClassificationModalOpen,
    message,
    savedEntryMonth,
    pendingDeleteId,
    justSavedManualEntryId,
    isSavingManualEntry,
    isDeletingManualEntry,
    isSavingManualAllocation,
    isSavingTransactionAllocation,
    startSavingManualEntry,
    startDeletingManualEntry,
    startSavingManualAllocation,
    startSavingTransactionAllocation,
    startNewManualEntry,
    openAllocationEditor,
    openClassificationEditor,
    changeClassificationType,
    handleManualEntryKindChange,
    submitManualEntry,
    deleteManualEntry,
    submitAllocationUpdate,
    submitClassificationUpdate,
  } = useHistoryEditors(query);

  const reviewCount = scope.pendingCount;
  const showManualsTable = shouldShowHistoryManuals({ month: scope.month });
  const hasDefinedCategories = categories.length > 0;
  const visibleTransactions = transactions;
  const availableAccounts = filterOptions.accounts;
  const filtersActive =
    searchQuery.trim().length > 0 ||
    reviewStatusFilter !== "all" ||
    !isHistoryAccountAll(accountFilter);
  const reportsHref = !historyMonthIsUnscoped(monthFilter)
    ? `/reports?month=${monthFilter}&mode=payment_date`
    : "/reports";
  const reviewHref = (() => {
    const params = new URLSearchParams();
    if (!historyMonthIsUnscoped(monthFilter)) params.set("month", monthFilter);
    if (!isHistoryAccountAll(accountFilter)) params.set("account", accountFilter);
    const query = params.toString();
    return query ? `/transactions/review?${query}` : "/transactions/review";
  })();
  const scopeLabel = !historyMonthIsUnscoped(scope.month)
    ? formatYearMonthLabel(scope.month)
    : "all months";

  return (
    <section
      className="flex flex-col gap-6 motion-safe:*:transition-opacity motion-safe:aria-busy:*:opacity-70"
      aria-busy={isLoading}
    >
      <HistoryResultsSummary
        scopeLabel={scopeLabel}
        totalCount={scope.totalCount}
        filteredCount={pagination.filteredCount}
        manualEntryCount={showManualsTable ? oneTimeManualEntries.length : 0}
        reviewCount={reviewCount}
      />

      <div className="opacity-100!">
        <HistoryMonthStepper
          defaultMonth={scope.defaultMonth}
          month={monthFilter}
          months={filterOptions.months}
          onChange={changeHistoryMonth}
        />
      </div>

      <HistoryReviewNotice
        reviewCount={reviewCount}
        totalCount={scope.totalCount}
        scopeLabel={scopeLabel}
        reviewHref={reviewHref}
        reportsHref={reportsHref}
      />
      <HistoryStatusMessages
        error={isManualEntryModalOpen ? null : error}
        message={message}
        savedEntryMonth={savedEntryMonth}
      />

      <section className="flex flex-col gap-6">
        <ManualEntrySheet
          open={isManualEntryModalOpen}
          onClose={() => setIsManualEntryModalOpen(false)}
          error={error}
          selectedManualEntry={selectedManualEntry}
          manualEntryForm={manualEntryForm}
          setManualEntryForm={setManualEntryForm}
          manualEntryAllocationForm={manualEntryAllocationForm}
          setManualEntryAllocationForm={setManualEntryAllocationForm}
          members={members}
          categoryCatalog={categoryCatalog}
          hasDefinedCategories={hasDefinedCategories}
          isSavingManualEntry={isSavingManualEntry}
          isSavingManualAllocation={isSavingManualAllocation}
          startNewManualEntry={startNewManualEntry}
          handleManualEntryKindChange={handleManualEntryKindChange}
          onSubmit={() => {
            startSavingManualEntry(() => submitManualEntry());
          }}
          onSaveAllocation={() => {
            if (!selectedManualEntry) return;
            startSavingManualAllocation(async () => {
              await submitAllocationUpdate({
                sourceId: selectedManualEntry.id,
                sourceType: "manual",
                form: manualEntryAllocationForm,
              });
            });
          }}
        />

        <DeleteEntryDialog
          entry={deleteConfirmationEntry}
          isDeleting={isDeletingManualEntry}
          onClose={() => setDeleteConfirmationId(null)}
          onConfirm={(manualEntryId) => {
            startDeletingManualEntry(() => deleteManualEntry(manualEntryId));
          }}
        />

        <ManualEntriesTable
          oneTimeManualEntries={oneTimeManualEntries}
          showManualsTable={showManualsTable}
          scopeMonth={scope.month}
          selectedManualEntryId={selectedManualEntryId}
          justSavedManualEntryId={justSavedManualEntryId}
          isDeleting={isDeletingManualEntry}
          pendingDeleteId={pendingDeleteId}
          onAdd={startNewManualEntry}
          onSelect={setSelectedManualEntryId}
          onEdit={(manualEntryId) => {
            setSelectedManualEntryId(manualEntryId);
            setIsManualEntryModalOpen(true);
          }}
          onRequestDelete={setDeleteConfirmationId}
        />
      </section>

      <Card as="article" className="flex min-w-0 flex-col gap-4">
        <div className="space-y-1">
          <CardTitle>Imported from the bank</CardTitle>
          <CardDescription>
            These rows come from statements. Cash and one-off entries stay in the list above,
            then both appear together in Reports.
          </CardDescription>
        </div>

        <HistoryFilterBar
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          accountFilter={accountFilter}
          setAccountFilter={setAccountFilter}
          availableAccounts={availableAccounts}
          reviewStatusFilter={reviewStatusFilter}
          setReviewStatusFilter={setReviewStatusFilter}
          visibleCount={visibleTransactions.length}
          filteredCount={pagination.filteredCount}
          scopeLabel={scopeLabel}
          filtersActive={filtersActive}
          onClearFilters={clearHistoryFilters}
        />

        <ImportedTransactionsTable
          transactions={visibleTransactions}
          scope={scope}
          selectedTransactionId={selectedTransactionId}
          openAllocationEditor={openAllocationEditor}
          openClassificationEditor={openClassificationEditor}
        />

        <HistoryPagination pagination={pagination} setPage={setPage} />
      </Card>

      <ClassificationSheet
        open={isClassificationModalOpen}
        onClose={() => setIsClassificationModalOpen(false)}
        selectedTransaction={selectedTransaction}
        classificationForm={classificationForm}
        setClassificationForm={setClassificationForm}
        changeClassificationType={changeClassificationType}
        categoryCatalog={categoryCatalog}
        members={members}
        onSave={() =>
          void submitClassificationUpdate().then((saved) => {
            if (saved) setIsClassificationModalOpen(false);
          })
        }
      />

      <AllocationSheet
        open={isAllocationModalOpen}
        onClose={() => setIsAllocationModalOpen(false)}
        selectedTransaction={selectedTransaction}
        form={transactionAllocationForm}
        setForm={setTransactionAllocationForm}
        isSaving={isSavingTransactionAllocation}
        onSave={() =>
          selectedTransaction
            ? startSavingTransactionAllocation(() =>
                submitAllocationUpdate({
                  sourceId: selectedTransaction.id,
                  sourceType: "transaction",
                  form: transactionAllocationForm,
                }).then((saved) => {
                  if (saved) setIsAllocationModalOpen(false);
                }),
              )
            : undefined
        }
      />
    </section>
  );
}
