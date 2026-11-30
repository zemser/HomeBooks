"use client";

import { changeTone, formatPercent, formatSignedMoney, formatSignedPercent } from "@/components/investments/format";
import type { InvestmentAssetClass } from "@/features/investments/classification";
import type {
  InvestmentAllocationSegment,
  InvestmentPortfolioSummaryView,
} from "@/features/investments/holdings-table";
import { formatMoneyWithCurrency } from "@/lib/money/format";

type InvestmentAllocationCardProps = {
  segments: InvestmentAllocationSegment[];
  summary: InvestmentPortfolioSummaryView;
  selectedAssetClass: InvestmentAssetClass | null;
  onSelectAssetClass: (assetClass: InvestmentAssetClass | null) => void;
  workspaceCurrency: string;
};

export function InvestmentAllocationCard({
  segments,
  summary,
  selectedAssetClass,
  onSelectAssetClass,
  workspaceCurrency,
}: InvestmentAllocationCardProps) {
  if (segments.length === 0) {
    return null;
  }

  const barAriaLabel = segments
    .map((segment) => `${segment.label} ${formatPercent(segment.portfolioSharePct)}`)
    .join(", ");

  const hasExposureSignal =
    summary.foreignExposurePct !== null && summary.ilsExposurePct !== null;
  const hasGainBreakdown = summary.winnersCount > 0 || summary.losersCount > 0;

  return (
    <section className="card stack compact investment-allocation" aria-label="Portfolio allocation">
      <div className="investment-allocation-header">
        <div>
          <h2>Allocation</h2>
          <p className="muted-text">
            {selectedAssetClass
              ? "Filtering holdings by the selected asset class."
              : "Click a category to filter the holdings table below."}
          </p>
        </div>
        {selectedAssetClass ? (
          <button
            type="button"
            className="button button-secondary button-compact"
            onClick={() => onSelectAssetClass(null)}
          >
            Show all
          </button>
        ) : null}
      </div>

      <div
        className="investment-allocation-bar"
        role="img"
        aria-label={`Asset allocation: ${barAriaLabel}`}
      >
        {segments.map((segment) => {
          const share = segment.portfolioSharePct ?? 0;
          const isMuted = selectedAssetClass !== null && selectedAssetClass !== segment.assetClass;

          return (
            <span
              key={segment.assetClass}
              className={`investment-allocation-segment is-${segment.assetClass}${isMuted ? " is-muted" : ""}`}
              style={{ width: `${Math.max(share, 0.8)}%` }}
              title={`${segment.label}: ${formatPercent(segment.portfolioSharePct)} (${formatMoneyWithCurrency(segment.totalMarketValue, workspaceCurrency)})`}
            />
          );
        })}
      </div>

      <div
        className="investment-allocation-legend"
        role="group"
        aria-label="Filter holdings by asset class"
      >
        {segments.map((segment) => {
          const isSelected = selectedAssetClass === segment.assetClass;

          return (
            <button
              key={segment.assetClass}
              type="button"
              className={`investment-allocation-chip${isSelected ? " is-selected" : ""}`}
              aria-pressed={isSelected}
              onClick={() => onSelectAssetClass(isSelected ? null : segment.assetClass)}
            >
              <span className="investment-allocation-chip-top">
                <span className={`investment-allocation-dot is-${segment.assetClass}`} aria-hidden="true" />
                <span className="investment-allocation-chip-label">{segment.label}</span>
                <strong className="investment-allocation-chip-pct">
                  {formatPercent(segment.portfolioSharePct)}
                </strong>
              </span>
              <span className="investment-allocation-chip-meta">
                <span>{formatMoneyWithCurrency(segment.totalMarketValue, workspaceCurrency)}</span>
                {segment.gainLossPct !== null ? (
                  <span className={changeTone(segment.gainLossPct)}>
                    {formatSignedPercent(segment.gainLossPct)}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {hasExposureSignal || summary.topTwoSharePct !== null || hasGainBreakdown ? (
        <dl className="investment-signals">
          {hasExposureSignal ? (
            <div>
              <dt>Currency exposure (est.)</dt>
              <dd>
                {formatPercent(summary.foreignExposurePct)} foreign · {formatPercent(summary.ilsExposurePct)}{" "}
                {workspaceCurrency}
              </dd>
            </div>
          ) : null}

          {summary.topTwoSharePct !== null ? (
            <div>
              <dt>Top 2 positions</dt>
              <dd>{formatPercent(summary.topTwoSharePct)} of portfolio</dd>
            </div>
          ) : null}

          {hasGainBreakdown ? (
            <div>
              <dt>Winners / losers</dt>
              <dd className="investment-signal-split">
                {summary.winnersCount > 0 ? (
                  <span className="value-positive">
                    {summary.winnersCount} up ({formatSignedMoney(summary.winnersGainTotal, workspaceCurrency)})
                  </span>
                ) : null}
                {summary.winnersCount > 0 && summary.losersCount > 0 ? (
                  <span aria-hidden="true" className="muted-text">·</span>
                ) : null}
                {summary.losersCount > 0 ? (
                  <span className="value-negative">
                    {summary.losersCount} down ({formatSignedMoney(summary.losersLossTotal, workspaceCurrency)})
                  </span>
                ) : null}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </section>
  );
}
