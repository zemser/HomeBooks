"use client";

import Link from "next/link";
import { useState } from "react";

import {
  formatImportActivityRange,
  historyRowsHref,
  ownerKey,
  ownerLabel,
  reviewImportHref,
} from "./import-format";
import type { SavedImportSummary } from "./import-types";

type StatementOwnerFilter = "all" | "mine" | string;

type SavedStatementsListProps = {
  savedImports: SavedImportSummary[];
  currentMemberId?: string;
  onOpenStatement: () => void;
};

export function SavedStatementsList({
  savedImports,
  currentMemberId,
  onOpenStatement,
}: SavedStatementsListProps) {
  const [needsReviewOnly, setNeedsReviewOnly] = useState(false);
  const [ownerFilter, setOwnerFilter] = useState<StatementOwnerFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<string | null>(null);

  const totalPendingReviewCount = savedImports.reduce(
    (sum, item) => sum + item.reviewPendingCount,
    0,
  );
  const ownerChoices = (() => {
    const byId = new Map<string, string>();
    for (const item of savedImports) {
      const id = ownerKey(item);
      if (!byId.has(id)) byId.set(id, ownerLabel(item));
    }
    return [...byId.entries()]
      .map(([id, label]) => ({ id, label }))
      .sort((left, right) => {
        if (currentMemberId && left.id === currentMemberId) return -1;
        if (currentMemberId && right.id === currentMemberId) return 1;
        return left.label.localeCompare(right.label);
      });
  })();
  const sourceChoices = [
    ...new Set(
      savedImports
        .map((item) => item.sourceName?.trim())
        .filter((name): name is string => Boolean(name)),
    ),
  ];
  const statementFiltersActive = needsReviewOnly || ownerFilter !== "all" || Boolean(sourceFilter);
  const visibleImports = savedImports
    .filter((item) => {
      if (needsReviewOnly && item.reviewPendingCount === 0) return false;
      if (ownerFilter === "mine" && item.accountOwnerMemberId !== currentMemberId) return false;
      if (ownerFilter !== "all" && ownerFilter !== "mine" && ownerKey(item) !== ownerFilter) return false;
      if (sourceFilter && item.sourceName !== sourceFilter) return false;
      return true;
    })
    .sort((left, right) => Number(right.reviewPendingCount > 0) - Number(left.reviewPendingCount > 0));

  function clearStatementFilters() {
    setNeedsReviewOnly(false);
    setOwnerFilter("all");
    setSourceFilter(null);
  }

  const emptyStatementCopy = needsReviewOnly && ownerFilter === "mine"
    ? "You have no statements waiting for review."
    : needsReviewOnly
      ? "Nothing is waiting for review."
      : ownerFilter === "mine"
        ? "No statements for your accounts yet."
        : ownerFilter !== "all"
          ? "No statements match this person."
          : sourceFilter
            ? `No ${sourceFilter} statements match.`
            : "No statements match.";

  return (
        <article className="card stack">
          <h2>Saved bank statements</h2>
          <div className="statement-filters" role="group" aria-label="Filter saved statements">
            <button
              className="statement-filter"
              type="button"
              aria-pressed={!statementFiltersActive}
              onClick={clearStatementFilters}
            >
              All
            </button>
            <button
              className="statement-filter"
              type="button"
              aria-pressed={needsReviewOnly}
              onClick={() => setNeedsReviewOnly((current) => !current)}
            >
              Needs review{totalPendingReviewCount > 0 ? ` · ${totalPendingReviewCount}` : ""}
            </button>
            {ownerChoices.length > 1 && currentMemberId ? (
              <button
                className="statement-filter"
                type="button"
                aria-pressed={ownerFilter === "mine"}
                onClick={() => setOwnerFilter((current) => current === "mine" ? "all" : "mine")}
              >
                Mine
              </button>
            ) : null}
            {ownerChoices.length > 1
              ? ownerChoices
                  .filter((choice) => choice.id !== currentMemberId)
                  .map((choice) => (
                    <button
                      className="statement-filter"
                      type="button"
                      aria-pressed={ownerFilter === choice.id}
                      key={choice.id}
                      onClick={() => setOwnerFilter((current) => current === choice.id ? "all" : choice.id)}
                    >
                      {choice.label}
                    </button>
                  ))
              : null}
            {sourceChoices.length > 1
              ? sourceChoices.map((source) => (
                  <button
                    className="statement-filter"
                    type="button"
                    aria-pressed={sourceFilter === source}
                    key={source}
                    onClick={() => setSourceFilter((current) => current === source ? null : source)}
                  >
                    {source}
                  </button>
                ))
              : null}
          </div>

          {visibleImports.length === 0 ? (
            <p className="empty-state">{emptyStatementCopy}</p>
          ) : (
            <ul className="import-statement-list">
              {visibleImports.map((savedImport) => (
                <li className="import-statement-row" key={savedImport.id}>
                  <div className="import-statement-main">
                    <div className="import-statement-title">
                      <span className="badge badge-source">{savedImport.sourceName?.trim() || "Statement"}</span>
                      <Link href={historyRowsHref({ latestTransactionDate: savedImport.latestTransactionDate })}>
                        {formatImportActivityRange(savedImport)}
                      </Link>
                      <span>{ownerLabel(savedImport)}</span>
                    </div>
                    <p className="table-note">{savedImport.originalFilename}</p>
                    <p className="import-statement-progress">
                      {savedImport.reviewPendingCount > 0 ? (
                        <strong>{savedImport.reviewPendingCount} need review</strong>
                      ) : (
                        <span>Complete</span>
                      )}
                      <span className="table-note">
                        {savedImport.transactionCount} transaction{savedImport.transactionCount === 1 ? "" : "s"}
                      </span>
                    </p>
                  </div>
                  {savedImport.reviewPendingCount > 0 ? (
                    <Link
                      className="button"
                      href={reviewImportHref(savedImport.id)}
                      onClick={onOpenStatement}
                    >
                      Review
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </article>
  );
}
