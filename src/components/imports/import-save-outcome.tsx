"use client";

import Link from "next/link";

import { historyRowsHref, reviewImportHref } from "./import-format";
import type { SaveOutcome, SavedImportSummary } from "./import-types";

type ImportSaveOutcomeProps = {
  isDuplicate: boolean;
  saveOutcome: SaveOutcome | null;
  highlightedImport: SavedImportSummary | null;
  lastSavedImportId: string | null;
  onOpenStatement: () => void;
  onImportAnotherFile: () => void;
};

export function ImportSaveOutcome({
  isDuplicate,
  saveOutcome,
  highlightedImport,
  lastSavedImportId,
  onOpenStatement,
  onImportAnotherFile,
}: ImportSaveOutcomeProps) {
  const savedTransactionCount = saveOutcome?.transactionCount ?? highlightedImport?.transactionCount ?? 0;
  const savedReviewPendingCount = highlightedImport?.reviewPendingCount ?? 0;
  const savedUpdatedCount = saveOutcome?.updatedCount ?? 0;
  const savedOutcomeTitle = isDuplicate ? "Already imported" : "Import saved";
  const savedOutcomeCopy =
    isDuplicate
      ? "This file is already in the workspace."
      : `${savedTransactionCount} new transaction${savedTransactionCount === 1 ? "" : "s"} imported.`;
  const savedOutcomeNextStep =
    isDuplicate
      ? "Nothing new was added."
      : saveOutcome?.newlyValuedCount
      ? `Monthly rates arrived for ${saveOutcome.newlyValuedCount} charges after preview. Saved totals include their workspace values.`
      : savedUpdatedCount > 0
      ? `Updated ${savedUpdatedCount} older foreign charges with monthly rates.`
      : savedReviewPendingCount > 0
        ? `${savedReviewPendingCount} need review before reports are complete.`
        : "Nothing from this import is waiting in the review queue.";

  return (
                <div className="home-focus-card">
                  <span
                    className={`badge ${isDuplicate ? "badge-warning" : "badge-neutral"}`}
                  >
                    {savedOutcomeTitle}
                  </span>
                  <h3>{savedOutcomeCopy}</h3>
                  <p>{savedOutcomeNextStep}</p>
                  <div className="action-row">
                    <Link
                      className="button"
                      href={reviewImportHref(highlightedImport?.id ?? lastSavedImportId ?? "")}
                      onClick={onOpenStatement}
                    >
                      {isDuplicate
                        ? "Open the saved statement"
                        : savedReviewPendingCount > 0
                          ? `Review this statement · ${savedReviewPendingCount}`
                          : "Open this statement"}
                    </Link>
                    <button
                      className="button button-secondary"
                      type="button"
                      onClick={onImportAnotherFile}
                    >
                      {isDuplicate ? "Choose a different file" : "Upload another statement"}
                    </button>
                    {isDuplicate ? null : (
                      <Link
                        className="link-button"
                        href={historyRowsHref({
                          latestTransactionDate: highlightedImport?.latestTransactionDate,
                        })}
                      >
                        Open this statement in History
                      </Link>
                    )}
                  </div>
                </div>
  );
}
