"use client";

import { useState, type ReactNode } from "react";

import { ASSET_CLASS_COLORS } from "@/components/investments/asset-class-colors";
import {
  changeTone,
  formatPercent,
  formatSignedMoney,
  formatSignedPercent,
  formatWholeMoney,
} from "@/components/investments/format";
import { HoldingsTableRow } from "@/components/investments/holdings-table-row";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableHead,
  DataTableHeader,
} from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getInvestmentAssetClassLabel } from "@/features/investments/classification";
import {
  INVESTMENT_DUST_THRESHOLD_ILS,
  buildInvestmentPositionRows,
  gainLossPct,
  type InvestmentPositionRow,
} from "@/features/investments/holdings-table";
import type {
  InvestmentAccountHoldingsSnapshot,
  InvestmentAssetClass,
} from "@/features/investments/types";
import { cn } from "@/lib/cn";

export type HoldingsSortKey = "value" | "gain" | "return" | "name";
export type HoldingsSortDirection = "asc" | "desc";

type InvestmentHoldingsBoardProps = {
  accounts: InvestmentAccountHoldingsSnapshot[];
  ownerMemberId: string | null;
  selectedAccountId: string | null;
  selectedAssetClass: InvestmentAssetClass | null;
  sortKey: HoldingsSortKey;
  sortDirection: HoldingsSortDirection;
  onSelectAccountId: (accountId: string | null) => void;
  onSelectAssetClass: (assetClass: InvestmentAssetClass | null) => void;
  onChangeSort: (key: HoldingsSortKey, direction: HoldingsSortDirection) => void;
  showOwner: boolean;
  workspaceCurrency: string;
};

const SORT_LABELS: Record<HoldingsSortKey, string> = {
  value: "Value",
  gain: "Gain/loss",
  return: "Return %",
  name: "Name",
};

function compareNullableNumbers(
  left: number | null,
  right: number | null,
  direction: HoldingsSortDirection,
) {
  if (left === null && right === null) {
    return 0;
  }
  if (left === null) {
    return 1;
  }
  if (right === null) {
    return -1;
  }

  return direction === "desc" ? right - left : left - right;
}

function sortPositions(
  rows: InvestmentPositionRow[],
  sortKey: HoldingsSortKey,
  direction: HoldingsSortDirection,
) {
  return [...rows].sort((left, right) => {
    let diff = 0;

    if (sortKey === "name") {
      diff = direction === "asc"
        ? left.assetName.localeCompare(right.assetName)
        : right.assetName.localeCompare(left.assetName);
    } else if (sortKey === "value") {
      diff = direction === "desc"
        ? right.marketValue - left.marketValue
        : left.marketValue - right.marketValue;
    } else if (sortKey === "gain") {
      diff = compareNullableNumbers(left.gainLoss, right.gainLoss, direction);
    } else if (sortKey === "return") {
      diff = compareNullableNumbers(left.gainLossPct, right.gainLossPct, direction);
    }

    if (diff !== 0) {
      return diff;
    }

    return right.marketValue - left.marketValue || left.assetName.localeCompare(right.assetName);
  });
}

function matchesQuery(row: InvestmentPositionRow, query: string) {
  if (!query) {
    return true;
  }

  const needle = query.normalize("NFKC").toLowerCase();

  return (
    row.assetName.normalize("NFKC").toLowerCase().includes(needle)
    || (row.securityId ?? "").toLowerCase().includes(needle)
    || getInvestmentAssetClassLabel(row.assetClass).toLowerCase().includes(needle)
  );
}

function ToggleChip({
  isPressed,
  onClick,
  children,
}: {
  isPressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={isPressed}
      onClick={onClick}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40",
        isPressed
          ? "border-transparent bg-accent-soft font-medium text-accent-text"
          : "border-default text-primary hover:border-strong hover:bg-subtle",
      )}
    >
      {children}
    </button>
  );
}

export function InvestmentHoldingsBoard({
  accounts,
  ownerMemberId,
  selectedAccountId,
  selectedAssetClass,
  sortKey,
  sortDirection,
  onSelectAccountId,
  onSelectAssetClass,
  onChangeSort,
  showOwner,
  workspaceCurrency,
}: InvestmentHoldingsBoardProps) {
  const [query, setQuery] = useState("");
  const [hideDust, setHideDust] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const ownerScopedAccounts = ownerMemberId
    ? accounts.filter((account) => account.ownerMemberId === ownerMemberId)
    : accounts;
  const allOwnerPositions = buildInvestmentPositionRows(accounts, ownerMemberId, null);
  const accountScopedPositions = selectedAccountId
    ? buildInvestmentPositionRows(accounts, ownerMemberId, selectedAccountId)
    : allOwnerPositions;

  const availableClasses = [...new Map(
    accountScopedPositions.map((row) => [row.assetClass, getInvestmentAssetClassLabel(row.assetClass)]),
  ).entries()].sort((left, right) => {
    const leftValue = accountScopedPositions
      .filter((row) => row.assetClass === left[0])
      .reduce((sum, row) => sum + row.marketValue, 0);
    const rightValue = accountScopedPositions
      .filter((row) => row.assetClass === right[0])
      .reduce((sum, row) => sum + row.marketValue, 0);
    return rightValue - leftValue || left[1].localeCompare(right[1]);
  });

  const activeAssetClass =
    selectedAssetClass && availableClasses.some(([assetClass]) => assetClass === selectedAssetClass)
      ? selectedAssetClass
      : null;

  const dustCount = accountScopedPositions.filter(
    (row) => row.marketValue < INVESTMENT_DUST_THRESHOLD_ILS,
  ).length;
  const trimmedQuery = query.trim();

  const filteredRows = accountScopedPositions.filter((row) => {
    if (activeAssetClass && row.assetClass !== activeAssetClass) {
      return false;
    }

    if (hideDust && row.marketValue < INVESTMENT_DUST_THRESHOLD_ILS) {
      return false;
    }

    return matchesQuery(row, trimmedQuery);
  });

  const rows = sortPositions(filteredRows, sortKey, sortDirection);
  const hasActiveFilters = Boolean(
    trimmedQuery || selectedAccountId || activeAssetClass || (hideDust && dustCount > 0),
  );

  const filteredMarketValue = rows.reduce((sum, row) => sum + row.marketValue, 0);
  const filteredSharePct = rows.reduce((sum, row) => sum + (row.portfolioSharePct ?? 0), 0);
  const filteredHasCompleteGainLoss =
    rows.length > 0 && rows.every((row) => row.gainLoss !== null);
  const filteredGainLoss = filteredHasCompleteGainLoss
    ? rows.reduce((sum, row) => sum + (row.gainLoss ?? 0), 0)
    : null;
  const filteredReturnPct = gainLossPct(filteredMarketValue, filteredGainLoss);

  const exportHref = ownerMemberId
    ? `/api/investments/export?${new URLSearchParams({ ownerMemberId }).toString()}`
    : "/api/investments/export";

  function handleSortClick(key: HoldingsSortKey) {
    if (sortKey === key) {
      onChangeSort(key, sortDirection === "desc" ? "asc" : "desc");
      return;
    }

    onChangeSort(key, key === "name" ? "asc" : "desc");
  }

  function clearFilters() {
    setQuery("");
    setHideDust(false);
    onSelectAccountId(null);
    onSelectAssetClass(null);
  }

  function toggleExpanded(key: string) {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  if (allOwnerPositions.length === 0) {
    return null;
  }

  return (
    <Card as="article" className="flex flex-col gap-4" data-testid="investment-holdings">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <CardTitle>Holdings</CardTitle>
          <CardDescription>
            {allOwnerPositions.length} {allOwnerPositions.length === 1 ? "position" : "positions"}. The
            same security held in several accounts is shown once.
          </CardDescription>
        </div>
        <a className={buttonVariants({ variant: "secondary", size: "sm" })} href={exportHref}>
          Export
        </a>
      </CardHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-[1_1_20rem] flex-wrap gap-2.5">
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, security number, or class"
            aria-label="Search holdings"
            className="flex-[1_1_14rem] w-auto"
          />
          {ownerScopedAccounts.length > 1 ? (
            <Select
              aria-label="Filter by account"
              value={selectedAccountId ?? ""}
              onChange={(event) => onSelectAccountId(event.target.value || null)}
              wrapperClassName="flex-[0_1_14rem] min-w-0"
            >
              <option value="">All accounts ({ownerScopedAccounts.length})</option>
              {ownerScopedAccounts.map((account) => (
                <option key={account.accountId} value={account.accountId}>
                  {showOwner ? `${account.ownerDisplayName ?? "Unassigned"} · ` : ""}
                  {account.accountDisplayName}
                </option>
              ))}
            </Select>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sort holdings">
          {(Object.keys(SORT_LABELS) as HoldingsSortKey[]).map((key) => {
            const isActive = sortKey === key;

            return (
              <ToggleChip key={key} isPressed={isActive} onClick={() => handleSortClick(key)}>
                {SORT_LABELS[key]}
                {isActive ? (
                  <span aria-hidden="true">{sortDirection === "desc" ? " ↓" : " ↑"}</span>
                ) : null}
              </ToggleChip>
            );
          })}
        </div>
      </div>

      {availableClasses.length > 1 || dustCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {availableClasses.length > 1 ? (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by asset class">
              <ToggleChip isPressed={activeAssetClass === null} onClick={() => onSelectAssetClass(null)}>
                All classes
              </ToggleChip>
              {availableClasses.map(([assetClass, label]) => (
                <ToggleChip
                  key={assetClass}
                  isPressed={activeAssetClass === assetClass}
                  onClick={() => onSelectAssetClass(activeAssetClass === assetClass ? null : assetClass)}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ background: ASSET_CLASS_COLORS[assetClass] }}
                    aria-hidden="true"
                  />
                  {label}
                </ToggleChip>
              ))}
            </div>
          ) : null}

          {dustCount > 0 ? (
            <ToggleChip isPressed={hideDust} onClick={() => setHideDust((current) => !current)}>
              Hide &lt; {INVESTMENT_DUST_THRESHOLD_ILS} {workspaceCurrency} ({dustCount})
            </ToggleChip>
          ) : null}
        </div>
      ) : null}

      {hasActiveFilters ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-subtle px-3.5 py-2.5 text-sm tabular-nums-lining text-muted">
          <span role="status">
            Showing <strong className="font-semibold text-primary">{rows.length}</strong> of{" "}
            {allOwnerPositions.length} {allOwnerPositions.length === 1 ? "position" : "positions"}
            {rows.length > 0 ? (
              <>
                {" · "}
                {formatWholeMoney(filteredMarketValue, workspaceCurrency)} ({formatPercent(filteredSharePct)})
                {filteredGainLoss !== null ? (
                  <>
                    {" · "}
                    <span className={changeTone(filteredGainLoss)}>
                      {formatSignedMoney(filteredGainLoss, workspaceCurrency)}
                      {filteredReturnPct !== null
                        ? ` (${formatSignedPercent(filteredReturnPct)})`
                        : ""}
                    </span>
                  </>
                ) : null}
              </>
            ) : null}
          </span>
          <button
            type="button"
            className="cursor-pointer rounded text-sm font-medium text-accent-primary hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState variant="plain" headingLevel="h3" title="No holdings match the current filters." />
      ) : (
        <DataTable minWidthClassName="min-w-[42rem]" ariaLabel="Holdings">
          <DataTableHeader>
            <tr>
              <DataTableHead className="min-w-48 text-start">Asset</DataTableHead>
              <DataTableHead className="min-w-40 text-start">Held in</DataTableHead>
              <DataTableHead numeric>Invested</DataTableHead>
              <DataTableHead numeric>Value</DataTableHead>
              <DataTableHead numeric>Share</DataTableHead>
              <DataTableHead numeric>Gain/loss</DataTableHead>
            </tr>
          </DataTableHeader>
          <DataTableBody>
            {rows.map((row) => (
              <HoldingsTableRow
                key={row.key}
                row={row}
                showOwner={showOwner}
                isExpanded={expandedKeys.has(row.key)}
                workspaceCurrency={workspaceCurrency}
                onToggleExpanded={toggleExpanded}
              />
            ))}
          </DataTableBody>
        </DataTable>
      )}
    </Card>
  );
}
