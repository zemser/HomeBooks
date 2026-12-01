"use client";

import { Fragment, useState } from "react";

import {
  changeTone,
  formatPercent,
  formatQuantity,
  formatSignedMoney,
  formatSignedPercent,
  formatWholeMoney,
} from "@/components/investments/format";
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
import { formatMoneyWithCurrency } from "@/lib/money/format";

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

function heldInLabel(row: InvestmentPositionRow, showOwner: boolean) {
  if (row.holdings.length > 1) {
    return `${row.holdings.length} accounts`;
  }

  const holding = row.holdings[0];

  if (!holding) {
    return "-";
  }

  return showOwner ? `${holding.ownerDisplayName} · ${holding.accountDisplayName}` : holding.accountDisplayName;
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
    <article className="card stack compact" data-testid="investment-holdings">
      <div className="investment-holdings-header">
        <div>
          <h2>Holdings</h2>
          <p className="muted-text">
            {allOwnerPositions.length} {allOwnerPositions.length === 1 ? "position" : "positions"}. The
            same security held in several accounts is shown once.
          </p>
        </div>
        <a className="button button-secondary button-compact" href={exportHref}>
          Export
        </a>
      </div>

      <div className="investment-holdings-tools">
        <div className="investment-holdings-search-group">
          <input
            className="input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, security number, or class"
            aria-label="Search holdings"
          />
          {ownerScopedAccounts.length > 1 ? (
            <select
              className="input investment-account-select"
              aria-label="Filter by account"
              value={selectedAccountId ?? ""}
              onChange={(event) => onSelectAccountId(event.target.value || null)}
            >
              <option value="">All accounts ({ownerScopedAccounts.length})</option>
              {ownerScopedAccounts.map((account) => (
                <option key={account.accountId} value={account.accountId}>
                  {showOwner ? `${account.ownerDisplayName ?? "Unassigned"} · ` : ""}
                  {account.accountDisplayName}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="statement-filters" role="group" aria-label="Sort holdings">
          {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => {
            const isActive = sortKey === key;

            return (
              <button
                key={key}
                type="button"
                className="statement-filter"
                aria-pressed={isActive}
                onClick={() => handleSortClick(key)}
              >
                {SORT_LABELS[key]}
                {isActive ? (
                  <span className="investment-sort-dir" aria-hidden="true">
                    {sortDirection === "desc" ? " ↓" : " ↑"}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {availableClasses.length > 1 || dustCount > 0 ? (
        <div className="investment-holdings-filters-row">
          {availableClasses.length > 1 ? (
            <div className="statement-filters" role="group" aria-label="Filter by asset class">
              <button
                type="button"
                className="statement-filter"
                aria-pressed={activeAssetClass === null}
                onClick={() => onSelectAssetClass(null)}
              >
                All classes
              </button>
              {availableClasses.map(([assetClass, label]) => (
                <button
                  key={assetClass}
                  type="button"
                  className="statement-filter investment-class-pill"
                  aria-pressed={activeAssetClass === assetClass}
                  onClick={() =>
                    onSelectAssetClass(activeAssetClass === assetClass ? null : assetClass)
                  }
                >
                  <span
                    className={`investment-mix-swatch investment-asset-${assetClass}`}
                    aria-hidden="true"
                  />
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          {dustCount > 0 ? (
            <button
              type="button"
              className="statement-filter investment-dust-toggle"
              aria-pressed={hideDust}
              onClick={() => setHideDust((current) => !current)}
            >
              Hide &lt; {INVESTMENT_DUST_THRESHOLD_ILS} {workspaceCurrency} ({dustCount})
            </button>
          ) : null}
        </div>
      ) : null}

      {hasActiveFilters ? (
        <div className="investment-filtered-bar" role="status">
          <span>
            Showing <strong>{rows.length}</strong> of {allOwnerPositions.length}{" "}
            {allOwnerPositions.length === 1 ? "position" : "positions"}
            {rows.length > 0 ? (
              <>
                {" · "}
                {formatWholeMoney(filteredMarketValue, workspaceCurrency)} (
                {formatPercent(filteredSharePct)})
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
            className="investment-overview-link"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="empty-state">
          No holdings match the current filters.
        </p>
      ) : (
        <div className="table-wrap">
          <table className="data-table investment-positions-table">
            <thead>
              <tr>
                <th>Asset</th>
                <th>Held in</th>
                <th className="numeric-cell">Invested</th>
                <th className="numeric-cell">Value</th>
                <th className="numeric-cell">Share</th>
                <th className="numeric-cell">Gain/loss</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const canExpand = row.holdings.length > 1;
                const isExpanded = canExpand && expandedKeys.has(row.key);
                const quantityLabel = formatQuantity(row.quantity);

                return (
                  <Fragment key={row.key}>
                    <tr>
                      <td>
                        <strong dir="auto">{row.assetName}</strong>
                        <div className="table-note">
                          {getInvestmentAssetClassLabel(row.assetClass)}
                          {quantityLabel ? ` · ${quantityLabel} units` : ""}
                          {row.securityId ? ` · ${row.securityId}` : ""}
                        </div>
                      </td>
                      <td>
                        {canExpand ? (
                          <button
                            type="button"
                            className="investment-expand-button"
                            aria-expanded={isExpanded}
                            onClick={() => toggleExpanded(row.key)}
                          >
                            {heldInLabel(row, showOwner)}
                            <span aria-hidden="true" className="investment-expand-caret" />
                          </button>
                        ) : (
                          <span dir="auto">{heldInLabel(row, showOwner)}</span>
                        )}
                      </td>
                      <td className="numeric-cell muted-text">
                        {row.invested === null
                          ? "-"
                          : formatMoneyWithCurrency(row.invested, workspaceCurrency)}
                      </td>
                      <td className="numeric-cell">
                        {formatMoneyWithCurrency(row.marketValue, workspaceCurrency)}
                      </td>
                      <td className="numeric-cell">{formatPercent(row.portfolioSharePct)}</td>
                      <td className={`numeric-cell ${changeTone(row.gainLoss)}`}>
                        {row.gainLoss === null ? (
                          "-"
                        ) : (
                          <>
                            {formatSignedMoney(row.gainLoss, workspaceCurrency)}
                            <div className="table-note">{formatSignedPercent(row.gainLossPct)}</div>
                          </>
                        )}
                      </td>
                    </tr>
                    {isExpanded
                      ? row.holdings.map((holding) => {
                          const holdingQty = formatQuantity(holding.quantity);

                          return (
                            <tr key={`${row.key}-${holding.accountId}`} className="investment-position-subrow">
                              <td className="table-note">
                                {holdingQty ? `${holdingQty} units` : ""}
                              </td>
                              <td dir="auto">
                                {showOwner ? `${holding.ownerDisplayName} · ` : ""}
                                {holding.accountDisplayName}
                              </td>
                              <td className="numeric-cell muted-text">
                                {holding.invested === null
                                  ? "-"
                                  : formatMoneyWithCurrency(holding.invested, workspaceCurrency)}
                              </td>
                              <td className="numeric-cell">
                                {formatMoneyWithCurrency(holding.marketValue, workspaceCurrency)}
                              </td>
                              <td className="numeric-cell">
                                {formatPercent(holding.portfolioSharePct)}
                              </td>
                              <td className={`numeric-cell ${changeTone(holding.gainLoss)}`}>
                                {holding.gainLoss === null ? (
                                  "-"
                                ) : (
                                  <>
                                    {formatSignedMoney(holding.gainLoss, workspaceCurrency)}
                                    <div className="table-note">
                                      {formatSignedPercent(holding.gainLossPct)}
                                    </div>
                                  </>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

type SortKey = HoldingsSortKey;
