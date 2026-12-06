import { useEffect } from "react";

import { CLASSIFICATION_TYPES } from "@/features/expenses/constants";

import type {
  ReviewActions,
  ReviewMutations,
  ReviewSelection,
  ReviewWorkspaceState,
} from "./review-workspace-types";

export function useReviewKeyboard(
  state: ReviewWorkspaceState,
  {
    nextTransactionId,
    previousTransactionId,
    merchantCanCreateRule,
  }: Pick<ReviewSelection, "nextTransactionId" | "previousTransactionId" | "merchantCanCreateRule">,
  {
    changeBulkClassificationType,
    changeSingleClassificationType,
  }: Pick<ReviewActions, "changeBulkClassificationType" | "changeSingleClassificationType">,
  { runBulkClassification, runSingleClassification }: Pick<
    ReviewMutations,
    "runBulkClassification" | "runSingleClassification"
  >,
  { isBatching, showWideBatch }: { isBatching: boolean; showWideBatch: boolean },
) {
  const {
    reviewWorkspaceRef,
    isBulkModalOpen,
    isShortcutHelpOpen,
    isSavingBulk,
    isSubmittingBulk,
    startSavingBulk,
    isSavingSingle,
    isSubmittingSingle,
    startSavingSingle,
    setSelectedTransactionId,
    setSingleForm,
    setIsShortcutHelpOpen,
  } = state;

  function focusReviewRow(transactionId: string) {
    window.requestAnimationFrame(() => {
      const row = reviewWorkspaceRef.current?.querySelector<HTMLElement>(
        `[data-review-transaction-id="${transactionId}"]`,
      );
      if (!row) return;
      row.focus({ preventScroll: true });
      const wrap = row.closest(".review-table-wrap");
      if (!(wrap instanceof HTMLElement)) return;
      const rowRect = row.getBoundingClientRect();
      const wrapRect = wrap.getBoundingClientRect();
      const header = wrap.querySelector("thead");
      const headerHeight = header instanceof HTMLElement ? header.getBoundingClientRect().height : 0;
      if (rowRect.top < wrapRect.top + headerHeight) {
        wrap.scrollTop += rowRect.top - wrapRect.top - headerHeight;
      } else if (rowRect.bottom > wrapRect.bottom) {
        wrap.scrollTop += rowRect.bottom - wrapRect.bottom;
      }
    });
  }


  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement || (target instanceof HTMLElement && target.isContentEditable);
      const isInsideReviewDetail = target instanceof Element && Boolean(target.closest(".review-detail"));

      if (isBulkModalOpen || isShortcutHelpOpen || document.querySelector('[role="dialog"]')) return;
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        if (isTyping && !isInsideReviewDetail) return;
        event.preventDefault();
        if (isBatching) {
          if (!isSavingBulk && !isSubmittingBulk) startSavingBulk(() => void runBulkClassification());
        } else if (!isSavingSingle && !isSubmittingSingle) {
          startSavingSingle(() => void runSingleClassification());
        }
        return;
      }
      if (isTyping) return;

      if (event.key === "ArrowDown" && nextTransactionId) {
        event.preventDefault();
        setSelectedTransactionId(nextTransactionId);
        focusReviewRow(nextTransactionId);
      } else if (event.key === "ArrowUp" && previousTransactionId) {
        event.preventDefault();
        setSelectedTransactionId(previousTransactionId);
        focusReviewRow(previousTransactionId);
      } else if (/^[1-5]$/.test(event.key)) {
        event.preventDefault();
        const type = CLASSIFICATION_TYPES[Number(event.key) - 1];
        if (!type) return;
        if (isBatching) changeBulkClassificationType(type);
        else changeSingleClassificationType(type);
      } else if (event.key.toLocaleLowerCase() === "c") {
        event.preventDefault();
        const categorySelector = showWideBatch
          ? ".review-detail .review-batch-fields .category-combobox input"
          : ".review-detail .category-combobox input";
        reviewWorkspaceRef.current?.querySelector<HTMLInputElement>(categorySelector)?.focus();
      } else if (event.key.toLocaleLowerCase() === "r" && merchantCanCreateRule && !isBatching) {
        event.preventDefault();
        setSingleForm((current) => ({ ...current, createRule: !current.createRule }));
      } else if (event.key.toLocaleLowerCase() === "s" && nextTransactionId) {
        event.preventDefault();
        setSelectedTransactionId(nextTransactionId);
        focusReviewRow(nextTransactionId);
      } else if (event.key === "?") {
        event.preventDefault();
        setIsShortcutHelpOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

}
