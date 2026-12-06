"use client";

import { useState, type CSSProperties } from "react";

import type { ReviewQuery } from "@/features/expenses/review-query";
import type { ReviewQueueResponse } from "@/features/expenses/types";

import { BulkClassificationFields } from "./review/bulk-classification-fields";
import { ReviewBatchDialog } from "./review/review-batch-dialog";
import { ReviewDetailPanel } from "./review/review-detail-panel";
import { ReviewMobileBatchBar } from "./review/review-mobile-batch-bar";
import { ReviewQueueList } from "./review/review-queue-list";
import { deriveReviewScope } from "./review/review-scope";
import { ReviewShortcutsDialog } from "./review/review-shortcuts-dialog";
import { ReviewBoardStatus, ReviewScope, ReviewToolbar } from "./review/review-toolbar";
import { useReviewActions } from "./review/use-review-actions";
import { useReviewBatchLayout } from "./review/use-review-batch-layout";
import { useReviewBoardLock } from "./review/use-review-board-lock";
import { useReviewStacked } from "./review/use-review-breakpoint";
import { useReviewKeyboard } from "./review/use-review-keyboard";
import { useReviewMutations } from "./review/use-review-mutations";
import { useReviewQueueLoader } from "./review/use-review-queue-loader";
import { useReviewSelection } from "./review/use-review-selection";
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
    isSavingSingle,
    startSavingSingle,
    isSavingBulk,
    startSavingBulk,
    isSavingAllocation,
    startSavingAllocation,
    isSubmittingSingle,
    isSubmittingBulk,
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
  const loader = useReviewQueueLoader(state, { initialData, initialQuery, initialTransactionId });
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
    allocationEditable,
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
  const actions = useReviewActions(state, selection, isStacked);
  const {
    toggleSelectedTransaction,
    toggleAllVisible,
    clearFilters,
    clearFilter,
    selectImportForReview,
    categoryIdForName,
    createCategory,
    changeSingleClassificationType,
    acceptSuggestion,
    selectSimilarTransactions,
    openBulkClassification,
    closeBulkClassification,
    handleBulkDialogClose,
    clearMarks,
    changeBulkClassificationType,
    createBulkCategory,
  } = actions;
  const mutations = useReviewMutations(
    state,
    selection,
    actions,
    loader,
    initialTransactionId,
  );
  const {
    stopSelectedRule,
    runSingleClassification,
    runBulkClassification,
    undoLastClassification,
    submitAllocationUpdate,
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
      onCategoryChange={(category) =>
        setBulkForm((current) => ({ ...current, category, categoryId: categoryIdForName(category) }))
      }
      onCreateCategory={createBulkCategory}
      onAttributionChange={(next) => setBulkForm((current) => ({ ...current, ...next }))}
      onSplitChange={(splitForSettlement) =>
        setBulkForm((current) => ({ ...current, splitForSettlement }))
      }
    />
  );

  return (
    <section
      className={`stack review-workspace${boardLocked ? " review-workspace-locked" : ""}`}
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
        className="review-board"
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
            isSavingBulk={isSavingBulk}
            isSubmittingBulk={isSubmittingBulk}
            startSavingBulk={startSavingBulk}
            runBulkClassification={runBulkClassification}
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
          form={{
            selectedTransactionInQueue,
            singleForm,
            setSingleForm,
            changeSingleClassificationType,
            categories,
            recentCategories,
            categoryIdForName,
            createCategory,
            members,
            memberSelectRef,
            merchantCanCreateRule,
            stopSelectedRule,
            similarVisibleTransactionIds,
            ruleAttributionNote,
            selectSimilarTransactions,
            selectedTransactionCurrencyState,
            selectedQueuePosition,
            selectedFilteredPosition,
            pagination,
            summary,
            selectedReportTargets,
            allocationEditable,
            allocationForm,
            setAllocationForm,
            isSavingAllocation,
            startSavingAllocation,
            submitAllocationUpdate,
            focusTransaction,
            selectedIds,
            isStacked,
            isBatching,
            acceptSuggestion,
          }}
          isSavingBulk={isSavingBulk}
          isSubmittingBulk={isSubmittingBulk}
          startSavingBulk={startSavingBulk}
          runBulkClassification={runBulkClassification}
          clearMarks={clearMarks}
          isSavingSingle={isSavingSingle}
          isSubmittingSingle={isSubmittingSingle}
          startSavingSingle={startSavingSingle}
          runSingleClassification={runSingleClassification}
          nextTransactionId={nextTransactionId}
          previousTransactionId={previousTransactionId}
          setSelectedTransactionId={setSelectedTransactionId}
          selectedHistoryHref={selectedHistoryHref}
        />
      </div>

      {isStacked && isBatching ? (
        <ReviewMobileBatchBar
          batchDockRef={batchDockRef}
          batchDockBottom={batchDockBottom}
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
