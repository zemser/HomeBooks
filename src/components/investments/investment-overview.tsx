"use client";

import { AllocationBreakdownLists } from "@/components/investments/allocation-breakdown-list";
import {
  ASSET_CLASS_COLORS,
  CURRENCY_EXPOSURE_COLORS,
} from "@/components/investments/asset-class-colors";
import { AssetMixChart } from "@/components/investments/asset-mix-chart";
import {
  changeTone,
  formatPercent,
  formatSignedPercent,
  formatSignedWholeMoney,
  formatWholeMoney,
} from "@/components/investments/format";
import {
  OVERVIEW_LINK_CLASS,
  RANK_LIST_CLASS,
  RANK_NAME_CLASS,
  RANK_ROW_CLASS,
  ROW_BUTTON_CLASS,
  ShareBar,
  SUBSECTION_CLASS,
} from "@/components/investments/share-bar";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBanner } from "@/components/ui/status-banner";
import { buildInvestmentPortfolioReport } from "@/features/investments/reporting";
import type {
  InvestmentAccountHoldingsSnapshot,
  InvestmentAssetClass,
} from "@/features/investments/types";
import { cn } from "@/lib/cn";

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
    <div className="grid items-start gap-4 min-[821px]:grid-cols-2">
      {staleAccountCount > 0 ? (
        <StatusBanner
          tone="warning"
          role="note"
          className="min-[821px]:col-span-2"
          title="Needs an update"
          action={
            <Button variant="secondary" size="sm" onClick={onShowAccounts}>
              Review accounts
            </Button>
          }
        >
          {staleAccountCount === 1 ? "1 account hasn't" : `${staleAccountCount} accounts haven't`} been
          updated in over 45 days.
        </StatusBanner>
      ) : null}

      <Card className="flex min-w-0 flex-col gap-4" aria-labelledby="investment-mix-title">
        <CardHeader className="items-baseline">
          <CardTitle id="investment-mix-title">Asset mix</CardTitle>
          <span className="text-xs text-muted">Click a class to filter holdings</span>
        </CardHeader>
        <AssetMixChart
          items={report.assetMix}
          workspaceCurrency={workspaceCurrency}
          onSelectAssetClass={onFilterHoldingsByAssetClass}
        />
        <ul className="grid gap-0.5" aria-label="Asset classes">
          {report.assetMix.map((item) => (
            <li key={item.assetClass}>
              <button
                type="button"
                className={cn(
                  ROW_BUTTON_CLASS,
                  "grid-cols-[auto_minmax(0,1fr)_3.6rem_3.1rem] items-center gap-2 text-sm tabular-nums-lining min-[481px]:grid-cols-[auto_minmax(0,1fr)_auto_3.8rem_3.3rem]",
                )}
                onClick={() => onFilterHoldingsByAssetClass(item.assetClass)}
              >
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ background: ASSET_CLASS_COLORS[item.assetClass] }}
                  aria-hidden="true"
                />
                <span className="truncate text-primary">{item.assetClassLabel}</span>
                <span className="hidden text-xs text-muted min-[481px]:inline">
                  {formatWholeMoney(item.totalMarketValue, workspaceCurrency)}
                </span>
                <span className={`text-end text-xs font-medium ${changeTone(item.totalGainLossPct)}`}>
                  {item.totalGainLossPct !== null ? formatSignedPercent(item.totalGainLossPct) : ""}
                </span>
                <strong className="text-end font-semibold text-primary">{formatPercent(item.portfolioSharePct)}</strong>
              </button>
            </li>
          ))}
        </ul>
        {estimatedCount > 0 ? (
          <p className="text-xs text-muted">
            {estimatedCount} {estimatedCount === 1 ? "holding's type is" : "holdings' types are"} estimated from
            the name.
          </p>
        ) : null}
      </Card>

      <Card className="flex min-w-0 flex-col gap-4" aria-labelledby="investment-exposure-title">
        <CardTitle id="investment-exposure-title">Concentration &amp; FX exposure</CardTitle>
        <dl className="grid gap-4 min-[481px]:grid-cols-2">
          <div className="grid min-w-0 gap-0.5">
            <dt className="text-xs text-muted">Largest position</dt>
            <dd className="text-xl font-semibold tabular-nums-lining text-primary">
              {formatPercent(largestPosition?.portfolioSharePct ?? null)}
            </dd>
            {largestPosition ? (
              <dd className="truncate text-xs text-muted" dir="auto">{largestPosition.assetName}</dd>
            ) : null}
          </div>
          <div className="grid min-w-0 gap-0.5">
            <dt className="text-xs text-muted">Top 3 positions</dt>
            <dd className="text-xl font-semibold tabular-nums-lining text-primary">
              {formatPercent(positionCount > 0 ? topThreeSharePct : null)}
            </dd>
            <dd className="text-xs text-muted">
              {positionCount} {positionCount === 1 ? "unique position" : "unique positions"}
            </dd>
          </div>
        </dl>

        {report.currencyExposure.length > 0 ? (
          <div className="grid gap-2.5 border-t border-default pt-4">
            <span className={SUBSECTION_CLASS}>Estimated currency exposure</span>
            <div
              className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
              role="img"
              aria-label={report.currencyExposure
                .map((item) => `${item.label} ${formatPercent(item.portfolioSharePct)}`)
                .join(", ")}
            >
              {report.currencyExposure.map((item) => (
                <span
                  key={item.exposure}
                  className="min-w-[3px]"
                  style={{ flexGrow: item.totalMarketValue, background: CURRENCY_EXPOSURE_COLORS[item.exposure] }}
                />
              ))}
            </div>
            <ul className="grid gap-1.5">
              {report.currencyExposure.map((item) => (
                <li
                  key={item.exposure}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto_3.5rem] items-center gap-2 text-sm tabular-nums-lining text-primary"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ background: CURRENCY_EXPOSURE_COLORS[item.exposure] }}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                  <span className="text-xs text-muted">
                    {formatWholeMoney(item.totalMarketValue, workspaceCurrency)}
                  </span>
                  <strong className="text-end font-semibold">{formatPercent(item.portfolioSharePct)}</strong>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted">Estimated from security names; unhedged foreign ETFs count as foreign.</p>
          </div>
        ) : null}
      </Card>

      <Card className="flex min-w-0 flex-col gap-4" aria-labelledby="investment-top-title">
        <CardHeader className="items-baseline">
          <CardTitle id="investment-top-title">Largest positions</CardTitle>
          <button className={OVERVIEW_LINK_CLASS} type="button" onClick={onShowHoldings}>
            All holdings
          </button>
        </CardHeader>
        <ol className={RANK_LIST_CLASS}>
          {topPositions.map((position) => (
            <li key={position.positionKey} className="grid gap-1.5">
              <div className={RANK_ROW_CLASS}>
                <span dir="auto" className={RANK_NAME_CLASS}>{position.assetName}</span>
                <strong className="font-semibold">{formatPercent(position.portfolioSharePct)}</strong>
              </div>
              <ShareBar pct={position.portfolioSharePct} color={ASSET_CLASS_COLORS[position.assetClass]} />
              <span className="text-xs text-muted">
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
      </Card>

      {scoredPositionCount > 0 ? (
        <Card className="flex min-w-0 flex-col gap-4" aria-labelledby="investment-performance-title">
          <CardHeader className="items-baseline">
            <CardTitle id="investment-performance-title">Winners &amp; drags</CardTitle>
            <button
              className={OVERVIEW_LINK_CLASS}
              type="button"
              onClick={() => onSortHoldingsByReturn(showDrags ? "asc" : "desc")}
            >
              {showDrags ? "Worst return first" : "Best return first"}
            </button>
          </CardHeader>

          <div className="grid gap-2">
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
              {performance.gainersCount > 0 ? (
                <span className="bg-status-positive" style={{ flexGrow: performance.gainersCount }} />
              ) : null}
              {performance.flatCount > 0 ? (
                <span className="bg-strong" style={{ flexGrow: performance.flatCount }} />
              ) : null}
              {performance.losersCount > 0 ? (
                <span className="bg-status-negative" style={{ flexGrow: performance.losersCount }} />
              ) : null}
            </div>
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-2 text-sm tabular-nums-lining text-muted">
              <span>
                <strong className="font-semibold text-status-positive">{performance.gainersCount} up</strong>
                {performance.gainersCount > 0
                  ? ` (${formatSignedWholeMoney(performance.gainersTotalGain, workspaceCurrency)})`
                  : ""}
              </span>
              <span>
                <strong className={`font-semibold ${performance.losersCount > 0 ? "text-status-negative" : "text-primary"}`}>
                  {performance.losersCount} down
                </strong>
                {performance.losersCount > 0
                  ? ` (${formatSignedWholeMoney(performance.losersTotalLoss, workspaceCurrency)})`
                  : ""}
              </span>
            </div>
          </div>

          {moversList.length > 0 ? (
            <div className="grid gap-2.5 border-t border-default pt-4">
              <span className={SUBSECTION_CLASS}>{showDrags ? "Biggest drags" : "Top gainers"}</span>
              <ol className="grid gap-3">
                {moversList.map((position) => (
                  <li key={position.positionKey} className="grid gap-0.5">
                    <div className={RANK_ROW_CLASS}>
                      <span dir="auto" className={RANK_NAME_CLASS}>{position.assetName}</span>
                      <span className={`whitespace-nowrap font-semibold ${changeTone(position.totalGainLoss)}`}>
                        {position.totalGainLoss !== null
                          ? formatSignedWholeMoney(position.totalGainLoss, workspaceCurrency)
                          : "-"}
                      </span>
                    </div>
                    <span className="text-xs text-muted">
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
        </Card>
      ) : null}

      <AllocationBreakdownLists
        report={report}
        showOwner={showOwner}
        workspaceCurrency={workspaceCurrency}
        onShowAccounts={onShowAccounts}
        onFilterHoldingsByAccount={onFilterHoldingsByAccount}
        onSelectOwner={onSelectOwner}
      />
    </div>
  );
}
