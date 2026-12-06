"use client";

import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";

import {
  formatImportActivityRange,
  historyRowsHref,
  ownerKey,
  ownerLabel,
  reviewImportHref,
} from "./import-format";
import type { SavedImportSummary } from "./import-types";

type StatementOwnerFilter = "all" | "mine" | string;
type ReviewStatusFilter = "all" | "needs-review";

const ALL_SOURCES = "__all_sources__";

type SavedStatementsListProps = {
  savedImports: SavedImportSummary[];
  currentMemberId?: string;
  onOpenStatement: () => void;
};

function StatementTitle({ savedImport }: { savedImport: SavedImportSummary }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <Badge tone="brand" size="sm" dir="auto">{savedImport.sourceName?.trim() || "Statement"}</Badge>
      <Link
        className="rounded-sm font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
        href={historyRowsHref({ latestTransactionDate: savedImport.latestTransactionDate })}
      >
        {formatImportActivityRange(savedImport)}
      </Link>
    </div>
  );
}

function StatementProgress({ savedImport }: { savedImport: SavedImportSummary }) {
  return savedImport.reviewPendingCount > 0 ? (
    <Badge tone="warning" size="sm">
      <span className="tabular-nums-lining">{savedImport.reviewPendingCount}</span>need review
    </Badge>
  ) : (
    <Badge tone="positive" size="sm">Complete</Badge>
  );
}

function transactionCountLabel(savedImport: SavedImportSummary) {
  return `${savedImport.transactionCount} transaction${savedImport.transactionCount === 1 ? "" : "s"}`;
}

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

  const reviewStatusOptions: SegmentedOption<ReviewStatusFilter>[] = [
    { value: "all", label: "All" },
    {
      value: "needs-review",
      label: `Needs review${totalPendingReviewCount > 0 ? ` · ${totalPendingReviewCount}` : ""}`,
    },
  ];
  const ownerOptions: SegmentedOption<StatementOwnerFilter>[] = [
    { value: "all", label: "Everyone" },
    ...(currentMemberId ? [{ value: "mine", label: "Mine" }] : []),
    ...ownerChoices
      .filter((choice) => choice.id !== currentMemberId)
      .map((choice) => ({ value: choice.id, label: choice.label })),
  ];
  const sourceOptions: SegmentedOption<string>[] = [
    { value: ALL_SOURCES, label: "All sources" },
    ...sourceChoices.map((source) => ({ value: source, label: source })),
  ];
  const scrollableTrack = "max-w-full overflow-x-auto";

  return (
    <Card as="article" className="flex min-w-0 flex-col gap-4">
      <CardHeader>
        <CardTitle>Saved bank statements</CardTitle>
      </CardHeader>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter saved statements">
        <SegmentedControl
          aria-label="Review status"
          size="sm"
          className={scrollableTrack}
          value={needsReviewOnly ? "needs-review" : "all"}
          onChange={(value) => setNeedsReviewOnly(value === "needs-review")}
          options={reviewStatusOptions}
        />
        {ownerChoices.length > 1 ? (
          <SegmentedControl
            aria-label="Account owner"
            size="sm"
            className={scrollableTrack}
            value={ownerFilter}
            onChange={setOwnerFilter}
            options={ownerOptions}
          />
        ) : null}
        {sourceChoices.length > 1 ? (
          <SegmentedControl
            aria-label="Statement source"
            size="sm"
            className={scrollableTrack}
            value={sourceFilter ?? ALL_SOURCES}
            onChange={(value) => setSourceFilter(value === ALL_SOURCES ? null : value)}
            options={sourceOptions}
          />
        ) : null}
        {statementFiltersActive ? (
          <Button variant="ghost" size="sm" onClick={clearStatementFilters}>
            Clear filters
          </Button>
        ) : null}
      </div>

      {visibleImports.length === 0 ? (
        <EmptyState
          variant="plain"
          headingLevel="h3"
          title={emptyStatementCopy}
          className="py-8"
          actions={statementFiltersActive ? (
            <Button variant="secondary" size="sm" onClick={clearStatementFilters}>
              Show all statements
            </Button>
          ) : undefined}
        />
      ) : (
        <>
          <DataTable className="hidden md:block" ariaLabel="Saved bank statements" minWidthClassName="min-w-[40rem]">
            <DataTableHeader>
              <tr>
                <DataTableHead className="text-start">Statement</DataTableHead>
                <DataTableHead className="text-start">Owner</DataTableHead>
                <DataTableHead className="text-start">Status</DataTableHead>
                <DataTableHead numeric>Transactions</DataTableHead>
                <DataTableHead><span className="sr-only">Actions</span></DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              {visibleImports.map((savedImport) => (
                <DataTableRow key={savedImport.id}>
                  <DataTableCell className="max-w-80">
                    <div className="flex min-w-0 flex-col gap-1">
                      <StatementTitle savedImport={savedImport} />
                      <span className="truncate text-xs text-muted" title={savedImport.originalFilename}>
                        <span dir="auto">{savedImport.originalFilename}</span>
                      </span>
                    </div>
                  </DataTableCell>
                  <DataTableCell><span dir="auto">{ownerLabel(savedImport)}</span></DataTableCell>
                  <DataTableCell><StatementProgress savedImport={savedImport} /></DataTableCell>
                  <DataTableCell numeric>{savedImport.transactionCount}</DataTableCell>
                  <DataTableCell className="text-right">
                    {savedImport.reviewPendingCount > 0 ? (
                      <ButtonLink size="sm" href={reviewImportHref(savedImport.id)} onClick={onOpenStatement}>
                        Review<span className="sr-only"> {formatImportActivityRange(savedImport)} statement</span>
                      </ButtonLink>
                    ) : null}
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTable>

          <ul className="flex flex-col divide-y divide-default md:hidden" aria-label="Saved bank statements">
            {visibleImports.map((savedImport) => (
              <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0" key={savedImport.id}>
                <StatementTitle savedImport={savedImport} />
                <span className="truncate text-xs text-muted" title={savedImport.originalFilename}>
                  <span dir="auto">{savedImport.originalFilename}</span>
                </span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                  <span dir="auto">{ownerLabel(savedImport)}</span>
                  <span className="tabular-nums-lining">{transactionCountLabel(savedImport)}</span>
                  <StatementProgress savedImport={savedImport} />
                </div>
                {savedImport.reviewPendingCount > 0 ? (
                  <ButtonLink
                    size="sm"
                    className="self-start"
                    href={reviewImportHref(savedImport.id)}
                    onClick={onOpenStatement}
                  >
                    Review<span className="sr-only"> {formatImportActivityRange(savedImport)} statement</span>
                  </ButtonLink>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
