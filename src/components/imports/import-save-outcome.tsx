"use client";

import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { buildHistoryMonthHref } from "@/features/expenses/history-query";

import { reviewImportHref } from "./import-format";
import type { SaveOutcome, SavedImportSummary } from "./import-types";

type ImportSaveOutcomeProps = {
  isDuplicate: boolean;
  saveOutcome: SaveOutcome | null;
  lastSavedImport: SavedImportSummary | null;
  onOpenStatement: () => void;
  onImportAnotherFile: () => void;
};

export function ImportSaveOutcome({
  isDuplicate,
  saveOutcome,
  lastSavedImport,
  onOpenStatement,
  onImportAnotherFile,
}: ImportSaveOutcomeProps) {
  const savedTransactionCount = saveOutcome?.transactionCount ?? lastSavedImport?.transactionCount ?? 0;
  const savedReviewPendingCount = lastSavedImport?.reviewPendingCount ?? 0;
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
    <Card as="div" variant="subtle" className="flex flex-col gap-3">
      <div role="status" className="flex flex-col gap-3">
        <Badge tone={isDuplicate ? "warning" : "positive"} className="w-fit">
          {savedOutcomeTitle}
        </Badge>
        <div className="space-y-1">
          <h3 className="text-base font-semibold tracking-[-0.015em] text-primary">{savedOutcomeCopy}</h3>
          <p className="text-sm text-muted">{savedOutcomeNextStep}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink
          href={reviewImportHref(lastSavedImport?.id ?? "")}
          onClick={onOpenStatement}
        >
          {isDuplicate
            ? "Open the saved statement"
            : savedReviewPendingCount > 0
              ? `Review this statement · ${savedReviewPendingCount}`
              : "Open this statement"}
        </ButtonLink>
        <Button variant="secondary" onClick={onImportAnotherFile}>
          {isDuplicate ? "Choose a different file" : "Upload another statement"}
        </Button>
        {isDuplicate ? null : (
          <ButtonLink
            variant="ghost"
            href={buildHistoryMonthHref({ month: lastSavedImport?.latestTransactionDate })}
          >
            Open this statement in History
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}
