"use client";

import { useState, type CSSProperties } from "react";

import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import type { ReviewQuery } from "@/features/expenses/review-query";
import { getReviewSpreadState } from "@/features/expenses/spread-plan";
import { cn } from "@/lib/cn";
import type { ReviewQueueResponse } from "@/features/expenses/types";

import { BulkClassificationFields } from "./review/bulk-classification-fields";
import { createReviewActions } from "./review/review-actions";
import { ReviewBatchDialog } from "./review/review-batch-dialog";
import { ReviewClassificationFields } from "./review/review-classification-fields";
import { ReviewDetailForm } from "./review/review-detail-form";
import { ReviewDetailPanel } from "./review/review-detail-panel";
import { ReviewMobileBatchBar } from "./review/review-mobile-batch-bar";
import { createReviewMutations } from "./review/review-mutations";
import { ReviewQueueList } from "./review/review-queue-list";
import { deriveReviewScope, ReviewScope } from "./review/review-scope";
import { ReviewShortcutsDialog } from "./review/review-shortcuts-dialog";
import { ReviewSpreadControl } from "./review/review-spread-control";
import { ReviewBoardStatus, ReviewToolbar } from "./review/review-toolbar";
import { ReviewTransactionDetails } from "./review/review-transaction-details";
import { useReviewBatchLayout } from "./review/use-review-batch-layout";
import { useReviewBoardLock } from "./review/use-review-board-lock";
import { useReviewKeyboard } from "./review/use-review-keyboard";
import { useReviewQueueLoader } from "./review/use-review-queue-loader";
import { useReviewSelection } from "./review/use-review-selection";
import { useReviewStacked } from "./review/use-review-stacked";
import { useReviewWorkspaceState } from "./review/use-review-workspace-state";

type ReviewQueueClientProps = {
  initialData: ReviewQueueResponse;
  initialQuery: ReviewQuery;
  initialTransactionId: string | null;
};

export function ReviewQueueClient({
  initialData,
  initialQuery,
  initialTransactionId,
}: ReviewQueueClientProps) {
  const state = useReviewWorkspaceState({ initialData, initialQuery, initialTransactionId });
  const {
    summary,
    pagination,
    members,
    categories,
    recentCategories,
    focusTransaction,
    selectedTransactionId,
    setSelectedTransactionId,
    selectedIds,
    singleForm,
    setSingleForm,
    bulkForm,
    setBulkForm,
    bulkFormGeneration,
    allocationForm,
    setAllocationForm,
    isBulkModalOpen,
    isShortcutHelpOpen,
    setIsShortcutHelpOpen,
    isLoading,
    error,
    message,
    lastUndo,
    isUndoing,
    searchQuery,
    setSearchQuery,
    monthFilter,
    setMonthFilter,
    importFilter,
    setImportFilter,
    accountFilter,
    setAccountFilter,
    minimumAmount,
    maximumAmount,
    sort,
    setSort,
    view,
    setView,
    setPage,
    memberSelectRef,
    reviewWorkspaceRef,
  } = state;
  const isStacked = useReviewStacked();
  const {
    boardRef,
    scopeRef,
    locked: boardLocked,
    height: boardHeight,
  } = useReviewBoardLock(isStacked);
  const { loadQueue } = useReviewQueueLoader(state, { initialData, initialQuery, initialTransactionId });
  const selection = useReviewSelection(state);
  const {
    selectedTransaction,
    availableMonths,
    availableImports,
    availableAccounts,
    visibleQueue,
    allVisibleSelected,
    hasDefinedCategories,
    defaultImportId,
    filtersActive,
    activeFilterChips,
    selectedTransactionInQueue,
    similarVisibleTransactionIds,
    selectedQueueTransactions,
    bulkLockPayerToAccount,
    bulkAccountOwnerMemberId,
    selectedQueuePosition,
    selectedFilteredPosition,
    previousTransactionId,
    nextTransactionId,
    ruleAttributionNote,
    merchantCanCreateRule,
    selectedTransactionCurrencyState,
    selectedHistoryHref,
    queueClearHistoryHref,
    selectedReportTargets,
    queueClearReportHref,
    queueClearReportLabel,
  } = selection;
  const {
    activeImportSummary,
    monthScoped,
    explicitAllRemaining,
    activeReviewPercentage,
    activeReviewHandled,
    activeReviewRemaining,
    showLifetimeMeter,
    statementLibrary,
    showSourceColumn,
    reviewHero,
    advancedFilterCount,
  } = deriveReviewScope({
    summary,
    importFilter,
    monthFilter,
    accountFilter,
    minimumAmount,
    maximumAmount,
    sort,
    visibleQueue,
    defaultImportId,
  });
  const actions = createReviewActions(state, selection, isStacked);
  const {
    toggleSelectedTransaction,
    toggleAllVisible,
    clearFilters,
    clearFilter,
    selectImportForReview,
    categoryIdForName,
    changeSingleClassificationType,
    acceptSuggestion,
    selectSimilarTransactions,
    openBulkClassification,
    closeBulkClassification,
    handleBulkDialogClose,
    clearMarks,
    changeBulkClassificationType,
  } = actions;
  const mutations = createReviewMutations(state, selection, actions, {
    loadQueue,
    initialTransactionId,
  });
  const {
    stopSelectedRule,
    createCategory,
    saveSingle,
    isSavingSingleBusy,
    applyBulk,
    isApplyingBulk,
    undoLastClassification,
  } = mutations;

  const isBatching = selectedIds.length >= 2;
  const showWideBatch = isBatching && !isStacked;
  const markedPreview = selectedQueueTransactions.slice(0, 4);
  const markedRemainder = selectedQueueTransactions.length - markedPreview.length;
  useReviewKeyboard(state, selection, actions, mutations, { isBatching, showWideBatch });
  const { batchDockRef, batchDockBottom, batchDockHeight } = useReviewBatchLayout(state, {
    isStacked,
    isBatching,
  });

  const [panelMotion, setPanelMotion] = useState<{ mode: "batch" | "single"; swapped: boolean }>({
    mode: "single",
    swapped: false,
  });
  const panelMode = showWideBatch ? "batch" : "single";
  if (panelMotion.mode !== panelMode) {
    setPanelMotion({ mode: panelMode, swapped: true });
  }

  const bulkFields = (
    <BulkClassificationFields
      form={bulkForm}
      formGeneration={bulkFormGeneration}
      categories={categories}
      recentCategories={recentCategories}
      members={members}
      accountOwnerMemberId={bulkAccountOwnerMemberId}
      lockPayerToAccount={bulkLockPayerToAccount}
      hasDefinedCategories={hasDefinedCategories}
      onTypeChange={changeBulkClassificationType}
      onCategoryChange={(category, categoryId) =>
        setBulkForm((current) => ({
          ...current,
          category,
          categoryId: categoryId ?? categoryIdForName(category),
        }))
      }
      onCreateCategory={createCategory}
      onAttributionChange={(next) => setBulkForm((current) => ({ ...current, ...next }))}
      onSplitChange={(splitForSettlement) =>
        setBulkForm((current) => ({ ...current, splitForSettlement }))
      }
    />
  );

  return (
    <section
      className={cn(
        "review-workspace flex flex-col gap-[0.65rem] overflow-visible",
        boardLocked && "review-workspace-locked",
      )}
      ref={reviewWorkspaceRef}
      style={{ "--review-batch-dock-height": `${batchDockHeight}px` } as CSSProperties}
    >
      <ReviewScope
        scopeRef={scopeRef}
        reviewHero={reviewHero}
        showLifetimeMeter={showLifetimeMeter}
        monthScoped={monthScoped}
        activeReviewPercentage={activeReviewPercentage}
        activeReviewHandled={activeReviewHandled}
        activeReviewRemaining={activeReviewRemaining}
        statementLibrary={statementLibrary}
        explicitAllRemaining={explicitAllRemaining}
        importFilter={importFilter}
        summary={summary}
        selectImportForReview={selectImportForReview}
      />

      <div
        className="review-board grid min-w-0 grid-cols-[minmax(0,1fr)_28rem] grid-rows-[auto_minmax(0,1fr)] gap-[0.65rem] overflow-visible has-[.review-board-status]:grid-rows-[auto_auto_minmax(0,1fr)] review-stacked:flex review-stacked:flex-col"
        ref={boardRef}
        style={boardLocked && boardHeight != null ? { height: boardHeight } : undefined}
      >
        <ReviewToolbar
          view={view}
          setView={setView}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          advancedFilterCount={advancedFilterCount}
          availableImports={availableImports}
          importFilter={importFilter}
          setImportFilter={setImportFilter}
          availableMonths={availableMonths}
          monthFilter={monthFilter}
          setMonthFilter={setMonthFilter}
          availableAccounts={availableAccounts}
          accountFilter={accountFilter}
          setAccountFilter={setAccountFilter}
          sort={sort}
          setSort={setSort}
          setIsShortcutHelpOpen={setIsShortcutHelpOpen}
          activeFilterChips={activeFilterChips}
          clearFilter={clearFilter}
        />

        <ReviewBoardStatus
          error={error}
          message={message}
          lastUndo={lastUndo}
          isUndoing={isUndoing}
          undoLastClassification={undoLastClassification}
        />

        <ReviewQueueList
          pagination={pagination}
          visibleQueue={visibleQueue}
          filtersActive={filtersActive}
          clearFilters={clearFilters}
          selectedIds={selectedIds}
          toggleAllVisible={toggleAllVisible}
          isLoading={isLoading}
          activeImportSummary={activeImportSummary}
          summary={summary}
          selectImportForReview={selectImportForReview}
          queueClearReportHref={queueClearReportHref}
          queueClearReportLabel={queueClearReportLabel}
          queueClearHistoryHref={queueClearHistoryHref}
          showSourceColumn={showSourceColumn}
          allVisibleSelected={allVisibleSelected}
          selectedTransactionId={selectedTransactionId}
          setSelectedTransactionId={setSelectedTransactionId}
          toggleSelectedTransaction={toggleSelectedTransaction}
          setPage={setPage}
        >
          <ReviewBatchDialog
            isBulkModalOpen={isBulkModalOpen}
            handleBulkDialogClose={handleBulkDialogClose}
            selectedIds={selectedIds}
            bulkFields={bulkFields}
            isApplyingBulk={isApplyingBulk}
            applyBulk={applyBulk}
            closeBulkClassification={closeBulkClassification}
          />
        </ReviewQueueList>

        <ReviewDetailPanel
          panelMotion={panelMotion}
          panelMode={panelMode}
          showWideBatch={showWideBatch}
          selectedIds={selectedIds}
          selectedTransaction={selectedTransaction}
          markedPreview={markedPreview}
          markedRemainder={markedRemainder}
          bulkFields={bulkFields}
          isApplyingBulk={isApplyingBulk}
          applyBulk={applyBulk}
          clearMarks={clearMarks}
          isSavingSingleBusy={isSavingSingleBusy}
          saveSingle={saveSingle}
          nextTransactionId={nextTransactionId}
          previousTransactionId={previousTransactionId}
          setSelectedTransactionId={setSelectedTransactionId}
          selectedHistoryHref={selectedHistoryHref}
        >
          {selectedTransaction ? (
            <ReviewDetailForm
              selectedTransaction={selectedTransaction}
              selectedTransactionInQueue={selectedTransactionInQueue}
              focusTransaction={focusTransaction}
              selectedCount={selectedIds.length}
              isStacked={isStacked}
              isBatching={isBatching}
              selectedTransactionCurrencyState={selectedTransactionCurrencyState}
              acceptSuggestion={acceptSuggestion}
            >
              <ReviewClassificationFields
                selectedTransaction={selectedTransaction}
                selectedTransactionInQueue={selectedTransactionInQueue}
                singleForm={singleForm}
                setSingleForm={setSingleForm}
                changeSingleClassificationType={changeSingleClassificationType}
                categories={categories}
                recentCategories={recentCategories}
                categoryIdForName={categoryIdForName}
                createCategory={createCategory}
                members={members}
                memberSelectRef={memberSelectRef}
                merchantCanCreateRule={merchantCanCreateRule}
                stopSelectedRule={stopSelectedRule}
                similarVisibleTransactionIds={similarVisibleTransactionIds}
                ruleAttributionNote={ruleAttributionNote}
                selectSimilarTransactions={selectSimilarTransactions}
                spreadControl={
                  <ReviewSpreadControl
                    state={getReviewSpreadState({
                      selectedCount: selectedIds.length,
                      classificationType: singleForm.classificationType,
                      isReportableAmount: isReportableFxNormalizedSpend(selectedTransaction),
                      savedReportingMode: selectedTransaction.allocation?.reportingMode,
                    })}
                    form={allocationForm}
                    setForm={setAllocationForm}
                    amount={selectedTransaction.normalizedAmount}
                    currency={selectedTransaction.workspaceCurrency}
                    direction={selectedTransaction.direction}
                    sourceDate={selectedTransaction.transactionDate}
                  />
                }
              />
              <ReviewTransactionDetails
                selectedTransaction={selectedTransaction}
                selectedTransactionCurrencyState={selectedTransactionCurrencyState}
                selectedQueuePosition={selectedQueuePosition}
                selectedFilteredPosition={selectedFilteredPosition}
                pagination={pagination}
                summary={summary}
                selectedReportTargets={selectedReportTargets}
              />
            </ReviewDetailForm>
          ) : null}
        </ReviewDetailPanel>
      </div>

      {isStacked && isBatching ? (
        <ReviewMobileBatchBar
          batchDockRef={batchDockRef}
          batchDockBottom={batchDockBottom}
          isHidden={isBulkModalOpen}
          selectedIds={selectedIds}
          openBulkClassification={openBulkClassification}
          clearMarks={clearMarks}
        />
      ) : null}

      <ReviewShortcutsDialog
        open={isShortcutHelpOpen}
        onClose={() => setIsShortcutHelpOpen(false)}
      />
    </section>
  );
}
