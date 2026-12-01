"use client";

import {
  changeTone,
  formatPercent,
  formatSignedPercent,
  formatSignedWholeMoney,
  formatWholeMoney,
} from "@/components/investments/format";
import { buildInvestmentPortfolioReport } from "@/features/investments/reporting";
import type {
  InvestmentAccountHoldingsSnapshot,
  InvestmentAssetClass,
} from "@/features/investments/types";

type InvestmentOverviewProps = {
  accounts: InvestmentAccountHoldingsSnapshot[];
  showOwner: boolean;
  staleAccountCount: number;
  workspaceCurrency: string;
  onShowAccounts: () => void;
  onShowHoldings: () => void;
  onFilterHoldingsByAssetClass: (assetClass: InvestmentAssetClass) => void;
  onFilterHoldingsByAccount: (accountId: string) => void;
  onSortHoldingsByReturn: (direction: "asc" | "desc") => void;
  onSelectOwner: (ownerMemberId: string) => void;
};

const TOP_POSITION_COUNT = 5;

function ShareBar({ pct, assetClass }: { pct: number | null; assetClass?: InvestmentAssetClass }) {
  return (
    <span className="investment-share-bar" aria-hidden="true">
      <span
        className={assetClass ? `investment-asset-${assetClass}` : undefined}
        style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%` }}
      />
    </span>
  );
}

export function InvestmentOverview({
  accounts,
  showOwner,
  staleAccountCount,
  workspaceCurrency,
  onShowAccounts,
  onShowHoldings,
  onFilterHoldingsByAssetClass,
  onFilterHoldingsByAccount,
  onSortHoldingsByReturn,
  onSelectOwner,
}: InvestmentOverviewProps) {
  if (accounts.length === 0) {
    return null;
  }

  const report = buildInvestmentPortfolioReport(accounts);
  const positionCount = report.topPositions.length;
  const topPositions = report.topPositions.slice(0, TOP_POSITION_COUNT);
  const largestPosition = report.topPositions[0] ?? null;
  const topThreeSharePct = report.topPositions
    .slice(0, 3)
    .reduce((sum, position) => sum + (position.portfolioSharePct ?? 0), 0);
  const estimatedCount = report.summary.estimatedAssetTypeCount;
  const { performance } = report;
  const scoredPositionCount =
    performance.gainersCount + performance.losersCount + performance.flatCount;
  const showDrags = performance.topDrags.length > 0;
  const moversList = showDrags ? performance.topDrags : performance.topGainers;

  return (
    <div className="investment-overview">
      {staleAccountCount > 0 ? (
        <p className="status warning investment-overview-notice">
          <span>
            {staleAccountCount === 1 ? "1 account hasn't" : `${staleAccountCount} accounts haven't`} been
            updated in over 45 days.
          </span>
          <button className="button button-secondary button-compact" type="button" onClick={onShowAccounts}>
            Review accounts
          </button>
        </p>
      ) : null}

      <section className="card investment-overview-card investment-overview-mix" aria-labelledby="investment-mix-title">
        <div className="investment-overview-card-header">
          <h2 id="investment-mix-title">Asset mix</h2>
          <span className="table-note">Click a class to filter holdings</span>
        </div>
        <div
          className="investment-mix-bar"
          role="img"
          aria-label={report.assetMix
            .map((item) => `${item.assetClassLabel} ${formatPercent(item.portfolioSharePct)}`)
            .join(", ")}
        >
          {report.assetMix.map((item) => (
            <span
              key={item.assetClass}
              className={`investment-asset-${item.assetClass}`}
              style={{ flexGrow: item.totalMarketValue }}
            />
          ))}
        </div>
        <ul className="investment-mix-legend">
          {report.assetMix.map((item) => (
            <li key={item.assetClass}>
              <button
                type="button"
                className="investment-mix-row-button"
                onClick={() => onFilterHoldingsByAssetClass(item.assetClass)}
              >
                <span className={`investment-mix-swatch investment-asset-${item.assetClass}`} aria-hidden="true" />
                <span className="investment-mix-label">{item.assetClassLabel}</span>
                <span className="investment-mix-value">{formatWholeMoney(item.totalMarketValue, workspaceCurrency)}</span>
                <span className={`investment-mix-return ${changeTone(item.totalGainLossPct)}`}>
                  {item.totalGainLossPct !== null ? formatSignedPercent(item.totalGainLossPct) : ""}
                </span>
                <strong className="investment-mix-share">{formatPercent(item.portfolioSharePct)}</strong>
              </button>
            </li>
          ))}
        </ul>
        {estimatedCount > 0 ? (
          <p className="table-note">
            {estimatedCount} {estimatedCount === 1 ? "holding's type is" : "holdings' types are"} estimated from
            the name.
          </p>
        ) : null}
      </section>

      <section className="card investment-overview-card" aria-labelledby="investment-exposure-title">
        <h2 id="investment-exposure-title">Concentration &amp; FX exposure</h2>
        <dl className="investment-overview-facts investment-overview-facts-inline">
          <div>
            <dt>Largest position</dt>
            <dd>{formatPercent(largestPosition?.portfolioSharePct ?? null)}</dd>
            {largestPosition ? <span className="table-note" dir="auto">{largestPosition.assetName}</span> : null}
          </div>
          <div>
            <dt>Top 3 positions</dt>
            <dd>{formatPercent(positionCount > 0 ? topThreeSharePct : null)}</dd>
            <span className="table-note">
              {positionCount} {positionCount === 1 ? "unique position" : "unique positions"}
            </span>
          </div>
        </dl>

        {report.currencyExposure.length > 0 ? (
          <div className="investment-exposure-section">
            <div className="investment-overview-card-header">
              <span className="investment-subsection-label">Estimated currency exposure</span>
            </div>
            <div
              className="investment-mix-bar investment-fx-bar"
              role="img"
              aria-label={report.currencyExposure
                .map((item) => `${item.label} ${formatPercent(item.portfolioSharePct)}`)
                .join(", ")}
            >
              {report.currencyExposure.map((item) => (
                <span
                  key={item.exposure}
                  className={`investment-fx-${item.exposure}`}
                  style={{ flexGrow: item.totalMarketValue }}
                />
              ))}
            </div>
            <ul className="investment-fx-legend">
              {report.currencyExposure.map((item) => (
                <li key={item.exposure}>
                  <span className={`investment-mix-swatch investment-fx-${item.exposure}`} aria-hidden="true" />
                  <span>{item.label}</span>
                  <span className="investment-mix-value">
                    {formatWholeMoney(item.totalMarketValue, workspaceCurrency)}
                  </span>
                  <strong className="investment-mix-share">{formatPercent(item.portfolioSharePct)}</strong>
                </li>
              ))}
            </ul>
            <p className="table-note">Estimated from security names; unhedged foreign ETFs count as foreign.</p>
          </div>
        ) : null}
      </section>

      <section className="card investment-overview-card" aria-labelledby="investment-top-title">
        <div className="investment-overview-card-header">
          <h2 id="investment-top-title">Largest positions</h2>
          <button className="investment-overview-link" type="button" onClick={onShowHoldings}>
            All holdings
          </button>
        </div>
        <ol className="investment-rank-list">
          {topPositions.map((position) => (
            <li key={position.positionKey}>
              <div className="investment-rank-row">
                <span dir="auto" className="investment-rank-name">{position.assetName}</span>
                <strong>{formatPercent(position.portfolioSharePct)}</strong>
              </div>
              <ShareBar pct={position.portfolioSharePct} assetClass={position.assetClass} />
              <span className="table-note">
                {position.assetClassLabel} · {formatWholeMoney(position.totalMarketValue, workspaceCurrency)}
                {position.totalGainLossPct !== null ? (
                  <>
                    {" · "}
                    <span className={changeTone(position.totalGainLossPct)}>
                      {formatSignedPercent(position.totalGainLossPct)}
                    </span>
                  </>
                ) : null}
                {position.accountCount > 1 ? ` · ${position.accountCount} accounts` : ""}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {scoredPositionCount > 0 ? (
        <section className="card investment-overview-card" aria-labelledby="investment-performance-title">
          <div className="investment-overview-card-header">
            <h2 id="investment-performance-title">Winners &amp; drags</h2>
            <button
              className="investment-overview-link"
              type="button"
              onClick={() => onSortHoldingsByReturn(showDrags ? "asc" : "desc")}
            >
              {showDrags ? "Worst return first" : "Best return first"}
            </button>
          </div>

          <div className="investment-winloss-summary">
            <div className="investment-winloss-bar" aria-hidden="true">
              {performance.gainersCount > 0 ? (
                <span
                  className="investment-winloss-up"
                  style={{ flexGrow: performance.gainersCount }}
                />
              ) : null}
              {performance.flatCount > 0 ? (
                <span
                  className="investment-winloss-flat"
                  style={{ flexGrow: performance.flatCount }}
                />
              ) : null}
              {performance.losersCount > 0 ? (
                <span
                  className="investment-winloss-down"
                  style={{ flexGrow: performance.losersCount }}
                />
              ) : null}
            </div>
            <div className="investment-winloss-counts">
              <span>
                <strong className="value-positive">{performance.gainersCount} up</strong>
                {performance.gainersCount > 0
                  ? ` (${formatSignedWholeMoney(performance.gainersTotalGain, workspaceCurrency)})`
                  : ""}
              </span>
              <span>
                <strong className={performance.losersCount > 0 ? "value-negative" : ""}>
                  {performance.losersCount} down
                </strong>
                {performance.losersCount > 0
                  ? ` (${formatSignedWholeMoney(performance.losersTotalLoss, workspaceCurrency)})`
                  : ""}
              </span>
            </div>
          </div>

          {moversList.length > 0 ? (
            <div className="investment-movers-section">
              <span className="investment-subsection-label">
                {showDrags ? "Biggest drags" : "Top gainers"}
              </span>
              <ol className="investment-movers-list">
                {moversList.map((position) => (
                  <li key={position.positionKey}>
                    <div className="investment-rank-row">
                      <span dir="auto" className="investment-rank-name">{position.assetName}</span>
                      <span className={`investment-mover-figure ${changeTone(position.totalGainLoss)}`}>
                        {position.totalGainLoss !== null
                          ? formatSignedWholeMoney(position.totalGainLoss, workspaceCurrency)
                          : "-"}
                      </span>
                    </div>
                    <span className="table-note">
                      {position.assetClassLabel} · {formatWholeMoney(position.totalMarketValue, workspaceCurrency)}
                      {position.totalGainLossPct !== null ? (
                        <>
                          {" · "}
                          <span className={changeTone(position.totalGainLossPct)}>
                            {formatSignedPercent(position.totalGainLossPct)}
                          </span>
                        </>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="card investment-overview-card" aria-labelledby="investment-accounts-title">
        <div className="investment-overview-card-header">
          <h2 id="investment-accounts-title">By account</h2>
          <button className="investment-overview-link" type="button" onClick={onShowAccounts}>
            Manage
          </button>
        </div>
        <ol className="investment-rank-list">
          {report.accountOverviews.map((account) => (
            <li key={account.accountId}>
              <button
                type="button"
                className="investment-rank-button"
                onClick={() => onFilterHoldingsByAccount(account.accountId)}
              >
                <div className="investment-rank-row">
                  <span dir="auto" className="investment-rank-name">
                    {showOwner ? `${account.ownerDisplayName ?? "Unassigned"} · ` : ""}
                    {account.accountDisplayName}
                  </span>
                  <strong>{formatPercent(account.portfolioSharePct)}</strong>
                </div>
                <ShareBar pct={account.portfolioSharePct} />
                <span className="table-note">
                  {formatWholeMoney(account.totalMarketValue, workspaceCurrency)}
                  {account.totalGainLoss !== null ? (
                    <>
                      {" · "}
                      <span className={changeTone(account.totalGainLoss)}>
                        {formatSignedWholeMoney(account.totalGainLoss, workspaceCurrency)}
                        {account.totalGainLossPct !== null
                          ? ` (${formatSignedPercent(account.totalGainLossPct)})`
                          : ""}
                      </span>
                    </>
                  ) : null}
                  {" · "}
                  {account.holdingCount} {account.holdingCount === 1 ? "position" : "positions"}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      {showOwner && report.ownerOverviews.length > 1 ? (
        <section className="card investment-overview-card" aria-labelledby="investment-owners-title">
          <h2 id="investment-owners-title">By person</h2>
          <ol className="investment-rank-list">
            {report.ownerOverviews.map((owner) => (
              <li key={owner.ownerKey}>
                {owner.ownerMemberId ? (
                  <button
                    type="button"
                    className="investment-rank-button"
                    onClick={() => onSelectOwner(owner.ownerMemberId!)}
                  >
                    <div className="investment-rank-row">
                      <span className="investment-rank-name">{owner.ownerDisplayName}</span>
                      <strong>{formatPercent(owner.portfolioSharePct)}</strong>
                    </div>
                    <ShareBar pct={owner.portfolioSharePct} />
                    <span className="table-note">
                      {formatWholeMoney(owner.totalMarketValue, workspaceCurrency)}
                      {owner.totalGainLossPct !== null ? (
                        <>
                          {" · "}
                          <span className={changeTone(owner.totalGainLossPct)}>
                            {formatSignedPercent(owner.totalGainLossPct)}
                          </span>
                        </>
                      ) : null}
                      {owner.dominantAssetClassLabel
                        ? ` · mostly ${owner.dominantAssetClassLabel.toLowerCase()} (${formatPercent(owner.dominantAssetClassSharePct)})`
                        : ""}
                    </span>
                  </button>
                ) : (
                  <>
                    <div className="investment-rank-row">
                      <span className="investment-rank-name">{owner.ownerDisplayName}</span>
                      <strong>{formatPercent(owner.portfolioSharePct)}</strong>
                    </div>
                    <ShareBar pct={owner.portfolioSharePct} />
                    <span className="table-note">
                      {formatWholeMoney(owner.totalMarketValue, workspaceCurrency)}
                      {owner.dominantAssetClassLabel
                        ? ` · mostly ${owner.dominantAssetClassLabel.toLowerCase()} (${formatPercent(owner.dominantAssetClassSharePct)})`
                        : ""}
                    </span>
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
