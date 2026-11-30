"use client";

import { Fragment, useState } from "react";

import {
  changeTone,
  formatPercent,
  formatQuantity,
  formatSignedMoney,
  formatSignedPercent,
} from "@/components/investments/format";
import {
  getInvestmentAssetClassLabel,
  type InvestmentAssetClass,
} from "@/features/investments/classification";
import {
  INVESTMENT_DUST_THRESHOLD_ILS,
  buildInvestmentPositionRows,
  type InvestmentPositionRow,
} from "@/features/investments/holdings-table";
import type { InvestmentAccountHoldingsSnapshot } from "@/features/investments/types";
import { formatMoneyWithCurrency } from "@/lib/money/format";

type InvestmentHoldingsBoardProps = {
  accounts: InvestmentAccountHoldingsSnapshot[];
  ownerMemberId: string | null;
  accountId: string | null;
  assetClass: InvestmentAssetClass | null;
  onClearAccount: () => void;
  onClearAssetClass: () => void;
  showOwner: boolean;
  workspaceCurrency: string;
};

type SortKey = "value" | "gain" | "returnPct" | "name";
type SortDirection = "asc" | "desc";

const SORT_LABELS: Record<SortKey, string> = {
  value: "Value",
  gain: "Gain/loss",
  returnPct: "Return %",
  name: "Name",
};

const DEFAULT_SORT_DIRECTION: Record<SortKey, SortDirection> = {
  value: "desc",
  gain: "desc",
  returnPct: "desc",
  name: "asc",
};

function compareNullableNumbers(
  left: number | null,
  right: number | null,
  direction: SortDirection,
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
  sortKey: SortKey,
  direction: SortDirection,
) {
  return [...rows].sort((left, right) => {
    let comparison = 0;

    if (sortKey === "value") {
      comparison = direction === "desc"
        ? right.marketValue - left.marketValue
        : left.marketValue - right.marketValue;
    } else if (sortKey === "gain") {
      comparison = compareNullableNumbers(left.gainLoss, right.gainLoss, direction);
    } else if (sortKey === "returnPct") {
      comparison = compareNullableNumbers(left.gainLossPct, right.gainLossPct, direction);
    } else {
      comparison = direction === "asc"
        ? left.assetName.localeCompare(right.assetName)
        : right.assetName.localeCompare(left.assetName);
    }

    return comparison || left.assetName.localeCompare(right.assetName);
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

  return showOwner
    ? `${holding.ownerDisplayName} · ${holding.accountDisplayName}`
    : holding.accountDisplayName;
}

export function InvestmentHoldingsBoard({
  accounts,
  ownerMemberId,
  accountId,
  assetClass,
  onClearAccount,
  onClearAssetClass,
  showOwner,
  workspaceCurrency,
}: InvestmentHoldingsBoardProps) {
  const [sortKey, setSortKey] = useState<SortKey>("value");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [query, setQuery] = useState("");
  const [hideDust, setHideDust] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const positions = buildInvestmentPositionRows(accounts, ownerMemberId, accountId);
  const dustCount = positions.filter(
    (position) => position.marketValue < INVESTMENT_DUST_THRESHOLD_ILS,
  ).length;
  const trimmedQuery = query.trim();
  const rows = sortPositions(positions, sortKey, sortDirection).filter((row) => {
    if (assetClass && row.assetClass !== assetClass) {
      return false;
    }

    if (hideDust && row.marketValue < INVESTMENT_DUST_THRESHOLD_ILS) {
      return false;
    }

    return matchesQuery(row, trimmedQuery);
  });

  const selectedAccount = accountId
    ? accounts.find((account) => account.accountId === accountId) ?? null
    : null;
  const hasActiveFilters = Boolean(selectedAccount || assetClass || trimmedQuery || hideDust);
  const filteredTotalValue = rows.reduce((sum, row) => sum + row.marketValue, 0);
  const exportHref = ownerMemberId
    ? `/api/investments/export?${new URLSearchParams({ ownerMemberId }).toString()}`
    : "/api/investments/export";

  function handleSortClick(nextKey: SortKey) {
    if (nextKey === sortKey) {
      setSortDirection((current) => (current === "desc" ? "asc" : "desc"));
      return;
    }

    setSortKey(nextKey);
    setSortDirection(DEFAULT_SORT_DIRECTION[nextKey]);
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

  if (positions.length === 0) {
    return null;
  }

  return (
    <article className="card stack compact" data-testid="investment-holdings">
      <div className="investment-holdings-header">
        <div>
          <h2>Holdings</h2>
          <p className="muted-text">
            {hasActiveFilters
              ? `Showing ${rows.length} of ${positions.length} ${positions.length === 1 ? "position" : "positions"} · ${formatMoneyWithCurrency(filteredTotalValue, workspaceCurrency)}`
              : `${positions.length} ${positions.length === 1 ? "position" : "positions"}. The same security held in several accounts is shown once.`}
          </p>
        </div>
        <a className="button button-secondary button-compact" href={exportHref}>
          Export
        </a>
      </div>

      {selectedAccount || assetClass ? (
        <div className="investment-active-filters" aria-label="Active filters">
          {selectedAccount ? (
            <button
              type="button"
              className="investment-filter-pill"
              onClick={onClearAccount}
            >
              <span>Account: {selectedAccount.accountDisplayName}</span>
              <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {assetClass ? (
            <button
              type="button"
              className="investment-filter-pill"
              onClick={onClearAssetClass}
            >
              <span>Category: {getInvestmentAssetClassLabel(assetClass)}</span>
              <span aria-hidden="true">×</span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="investment-holdings-tools">
        <input
          className="input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name, security number, or category"
          aria-label="Search holdings"
        />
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
                  <span aria-hidden="true" className="investment-sort-arrow">
                    {sortDirection === "desc" ? " ↓" : " ↑"}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {dustCount > 0 ? (
          <button
            type="button"
            className="statement-filter"
            aria-pressed={hideDust}
            onClick={() => setHideDust((current) => !current)}
          >
            Hide &lt; {INVESTMENT_DUST_THRESHOLD_ILS} {workspaceCurrency} ({dustCount})
          </button>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="empty-state">
          {trimmedQuery
            ? `No holdings match “${trimmedQuery}”.`
            : "No holdings match the active filters."}
        </p>
      ) : (
        <div className="table-wrap">
          <table className="data-table investment-positions-table">
            <thead>
              <tr>
                <th>Asset</th>
                <th>Held in</th>
                <th className="numeric-cell investment-col-invested">Invested</th>
                <th className="numeric-cell">Value</th>
                <th className="numeric-cell">Share</th>
                <th className="numeric-cell">Gain/loss</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const canExpand = row.holdings.length > 1;
                const isExpanded = canExpand && expandedKeys.has(row.key);
                const qtyLabel = formatQuantity(row.quantity);

                return (
                  <Fragment key={row.key}>
                    <tr>
                      <td>
                        <strong dir="auto">{row.assetName}</strong>
                        <div className="table-note">
                          {getInvestmentAssetClassLabel(row.assetClass)}
                          {row.securityId ? ` · ${row.securityId}` : ""}
                          {qtyLabel ? ` · ${qtyLabel} units` : ""}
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
                      <td className="numeric-cell investment-col-invested">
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
                          const lotQty = formatQuantity(holding.quantity);

                          return (
                            <tr key={`${row.key}-${holding.accountId}`} className="investment-position-subrow">
                              <td>
                                {lotQty ? `${lotQty} units` : ""}
                              </td>
                              <td dir="auto">
                                {showOwner ? `${holding.ownerDisplayName} · ` : ""}
                                {holding.accountDisplayName}
                              </td>
                              <td className="numeric-cell investment-col-invested">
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
