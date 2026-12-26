import type { ReactNode } from "react";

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
} from "@/components/investments/share-bar";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import type { buildInvestmentPortfolioReport } from "@/features/investments/reporting";

type AllocationBreakdownListsProps = {
  report: ReturnType<typeof buildInvestmentPortfolioReport>;
  showOwner: boolean;
  workspaceCurrency: string;
  onShowAccounts: () => void;
  onFilterHoldingsByAccount: (accountId: string) => void;
  onSelectOwner: (ownerMemberId: string) => void;
};

function BreakdownRow({
  name,
  pct,
  isNameAuto = false,
  children,
}: {
  name: string;
  pct: number | null;
  isNameAuto?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <span className={RANK_ROW_CLASS}>
        <span dir={isNameAuto ? "auto" : undefined} className={RANK_NAME_CLASS}>{name}</span>
        <strong className="font-semibold">{formatPercent(pct)}</strong>
      </span>
      <ShareBar pct={pct} />
      <span className="text-xs text-muted">{children}</span>
    </>
  );
}

export function AllocationBreakdownLists({
  report,
  showOwner,
  workspaceCurrency,
  onShowAccounts,
  onFilterHoldingsByAccount,
  onSelectOwner,
}: AllocationBreakdownListsProps) {
  return (
    <>
      <Card className="flex min-w-0 flex-col gap-4" aria-labelledby="investment-accounts-title">
        <CardHeader className="items-baseline">
          <CardTitle id="investment-accounts-title">By account</CardTitle>
          <button className={OVERVIEW_LINK_CLASS} type="button" onClick={onShowAccounts}>
            Manage
          </button>
        </CardHeader>
        <ol className={RANK_LIST_CLASS}>
          {report.accountOverviews.map((account) => (
            <li key={account.accountId}>
              <button
                type="button"
                className={ROW_BUTTON_CLASS}
                onClick={() => onFilterHoldingsByAccount(account.accountId)}
              >
                <BreakdownRow
                  name={`${showOwner ? `${account.ownerDisplayName ?? "Unassigned"} · ` : ""}${account.accountDisplayName}`}
                  pct={account.portfolioSharePct}
                  isNameAuto
                >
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
                </BreakdownRow>
              </button>
            </li>
          ))}
        </ol>
      </Card>

      {showOwner && report.ownerOverviews.length > 1 ? (
        <Card className="flex min-w-0 flex-col gap-4" aria-labelledby="investment-owners-title">
          <CardTitle id="investment-owners-title">By person</CardTitle>
          <ol className={RANK_LIST_CLASS}>
            {report.ownerOverviews.map((owner) => {
              const dominantClassNote = owner.dominantAssetClassLabel
                ? ` · mostly ${owner.dominantAssetClassLabel.toLowerCase()} (${formatPercent(owner.dominantAssetClassSharePct)})`
                : "";
              const ownerMemberId = owner.ownerMemberId;

              return (
                <li key={owner.ownerKey} className={ownerMemberId ? undefined : "grid gap-1.5"}>
                  {ownerMemberId ? (
                    <button
                      type="button"
                      className={ROW_BUTTON_CLASS}
                      onClick={() => onSelectOwner(ownerMemberId)}
                    >
                      <BreakdownRow name={owner.ownerDisplayName} pct={owner.portfolioSharePct}>
                        {formatWholeMoney(owner.totalMarketValue, workspaceCurrency)}
                        {owner.totalGainLossPct !== null ? (
                          <>
                            {" · "}
                            <span className={changeTone(owner.totalGainLossPct)}>
                              {formatSignedPercent(owner.totalGainLossPct)}
                            </span>
                          </>
                        ) : null}
                        {dominantClassNote}
                      </BreakdownRow>
                    </button>
                  ) : (
                    <BreakdownRow name={owner.ownerDisplayName} pct={owner.portfolioSharePct}>
                      {formatWholeMoney(owner.totalMarketValue, workspaceCurrency)}
                      {dominantClassNote}
                    </BreakdownRow>
                  )}
                </li>
              );
            })}
          </ol>
        </Card>
      ) : null}
    </>
  );
}
