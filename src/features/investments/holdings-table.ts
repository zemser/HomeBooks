import {
  getInvestmentAssetClassLabel,
  inferInvestmentCurrencyExposure,
  resolveInvestmentAssetClass,
  type InvestmentAssetClass,
} from "@/features/investments/classification";
import type {
  InvestmentAccountHoldingsSnapshot,
  InvestmentAssetType,
} from "@/features/investments/types";

export const INVESTMENT_ACCOUNT_STALE_AFTER_DAYS = 45;
export const INVESTMENT_DUST_THRESHOLD_ILS = 10;

export type InvestmentHoldingRow = {
  ownerMemberId: string | null;
  ownerDisplayName: string;
  accountId: string;
  accountDisplayName: string;
  sourceName: string | null;
  snapshotDate: string;
  assetName: string;
  securityId: string | null;
  assetClass: InvestmentAssetClass;
  assetClassLabel: string;
  quantity: number | null;
  invested: number | null;
  marketValue: number;
  gainLoss: number | null;
  gainLossPct: number | null;
  portfolioSharePct: number | null;
};

function sharePct(value: number, total: number) {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) {
    return null;
  }

  return (value / total) * 100;
}

export function impliedCostBasis(marketValue: number, gainLoss: number | null) {
  if (gainLoss === null) {
    return null;
  }

  const invested = marketValue - gainLoss;

  if (!Number.isFinite(invested) || invested <= 0) {
    return null;
  }

  return invested;
}

// Gain/loss is stored in ILS while legacy cost_basis rows can mix agorot/USD,
// so ILS invested amount and return percentage are derived from ILS value and gain.
export function gainLossPct(marketValue: number, gainLoss: number | null) {
  const invested = impliedCostBasis(marketValue, gainLoss);

  if (invested === null || gainLoss === null) {
    return null;
  }

  return (gainLoss / invested) * 100;
}

function includedAccounts(
  accounts: InvestmentAccountHoldingsSnapshot[],
  ownerMemberId: string | null,
  accountId: string | null = null,
) {
  return accounts.filter((account) => {
    if (ownerMemberId && account.ownerMemberId !== ownerMemberId) {
      return false;
    }

    if (accountId && account.accountId !== accountId) {
      return false;
    }

    return true;
  });
}

export function buildInvestmentHoldingRows(
  accounts: InvestmentAccountHoldingsSnapshot[],
  ownerMemberId: string | null,
): InvestmentHoldingRow[] {
  const rows = includedAccounts(accounts, ownerMemberId).flatMap((account) =>
    account.holdings.map((holding) => {
      const assetClass = resolveInvestmentAssetClass({
        assetName: holding.assetName,
        assetSymbol: holding.assetSymbol,
        storedAssetType: holding.assetType,
      });

      return {
        ownerMemberId: account.ownerMemberId,
        ownerDisplayName: account.ownerDisplayName ?? "Unassigned",
        accountId: account.accountId,
        accountDisplayName: account.accountDisplayName,
        sourceName: account.sourceName,
        snapshotDate: account.snapshotDate,
        assetName: holding.assetName,
        securityId: holding.assetSymbol,
        assetClass,
        assetClassLabel: getInvestmentAssetClassLabel(assetClass),
        quantity: holding.quantity,
        invested: impliedCostBasis(holding.marketValue, holding.gainLoss),
        marketValue: holding.marketValue,
        gainLoss: holding.gainLoss,
        gainLossPct: gainLossPct(holding.marketValue, holding.gainLoss),
      };
    }),
  );
  const total = rows.reduce((sum, row) => sum + row.marketValue, 0);

  return rows
    .map((row) => ({
      ...row,
      portfolioSharePct: sharePct(row.marketValue, total),
    }))
    .sort((left, right) => right.marketValue - left.marketValue || left.assetName.localeCompare(right.assetName));
}

export type InvestmentPositionHolding = {
  accountId: string;
  accountDisplayName: string;
  ownerDisplayName: string;
  sourceName: string | null;
  quantity: number | null;
  invested: number | null;
  marketValue: number;
  gainLoss: number | null;
  gainLossPct: number | null;
  portfolioSharePct: number | null;
};

export type InvestmentPositionRow = {
  key: string;
  assetName: string;
  securityId: string | null;
  assetType: InvestmentAssetType;
  assetClass: InvestmentAssetClass;
  quantity: number | null;
  invested: number | null;
  marketValue: number;
  gainLoss: number | null;
  gainLossPct: number | null;
  portfolioSharePct: number | null;
  holdings: InvestmentPositionHolding[];
};

export type InvestmentAllocationSegment = {
  assetClass: InvestmentAssetClass;
  label: string;
  totalMarketValue: number;
  portfolioSharePct: number | null;
  positionCount: number;
  holdingCount: number;
  totalGainLoss: number | null;
  gainLossPct: number | null;
};

export type InvestmentOwnerShare = {
  ownerMemberId: string;
  ownerDisplayName: string;
  totalMarketValue: number;
  sharePct: number | null;
};

export type InvestmentAccountMetrics = {
  portfolioSharePct: number | null;
  totalInvested: number | null;
  totalGainLoss: number | null;
  totalGainLossPct: number | null;
  changeSincePrevious: number | null;
};

export type InvestmentPortfolioSummaryView = {
  accountCount: number;
  positionCount: number;
  totalMarketValue: number;
  totalInvested: number | null;
  totalGainLoss: number | null;
  totalGainLossPct: number | null;
  changeSincePrevious: number | null;
  comparedAccountCount: number;
  winnersCount: number;
  losersCount: number;
  winnersGainTotal: number;
  losersLossTotal: number;
  topTwoSharePct: number | null;
  foreignExposureValue: number;
  ilsExposureValue: number;
  foreignExposurePct: number | null;
  ilsExposurePct: number | null;
  ownerShares: InvestmentOwnerShare[];
};

function positionKey(assetName: string, securityId: string | null) {
  const id = securityId?.trim();

  return id ? `id:${id}` : `name:${assetName.normalize("NFKC").trim().toLowerCase()}`;
}

export function buildInvestmentPositionRows(
  accounts: InvestmentAccountHoldingsSnapshot[],
  ownerMemberId: string | null,
  accountId: string | null = null,
): InvestmentPositionRow[] {
  const positions = new Map<
    string,
    Omit<InvestmentPositionRow, "gainLossPct" | "portfolioSharePct" | "invested" | "holdings"> & {
      missingGainLoss: boolean;
      missingQuantity: boolean;
      holdings: Omit<InvestmentPositionHolding, "portfolioSharePct">[];
    }
  >();

  for (const account of includedAccounts(accounts, ownerMemberId, accountId)) {
    for (const holding of account.holdings) {
      const key = positionKey(holding.assetName, holding.assetSymbol);
      const assetClass = resolveInvestmentAssetClass({
        assetName: holding.assetName,
        assetSymbol: holding.assetSymbol,
        storedAssetType: holding.assetType,
      });
      const position = positions.get(key) ?? {
        key,
        assetName: holding.assetName,
        securityId: holding.assetSymbol,
        assetType: holding.assetType,
        assetClass,
        quantity: null,
        marketValue: 0,
        gainLoss: null,
        missingGainLoss: false,
        missingQuantity: false,
        holdings: [],
      };

      position.marketValue += holding.marketValue;
      if (holding.gainLoss === null) {
        position.missingGainLoss = true;
      } else {
        position.gainLoss = (position.gainLoss ?? 0) + holding.gainLoss;
      }

      if (holding.quantity === null) {
        position.missingQuantity = true;
      } else {
        position.quantity = (position.quantity ?? 0) + holding.quantity;
      }

      position.holdings.push({
        accountId: account.accountId,
        accountDisplayName: account.accountDisplayName,
        ownerDisplayName: account.ownerDisplayName ?? "Unassigned",
        sourceName: account.sourceName,
        quantity: holding.quantity,
        invested: impliedCostBasis(holding.marketValue, holding.gainLoss),
        marketValue: holding.marketValue,
        gainLoss: holding.gainLoss,
        gainLossPct: gainLossPct(holding.marketValue, holding.gainLoss),
      });
      positions.set(key, position);
    }
  }

  const total = [...positions.values()].reduce((sum, position) => sum + position.marketValue, 0);

  return [...positions.values()]
    .map(({ missingGainLoss, missingQuantity, holdings, ...position }) => {
      const gainLoss = missingGainLoss ? null : position.gainLoss;
      const quantity = missingQuantity ? null : position.quantity;

      return {
        ...position,
        quantity,
        invested: impliedCostBasis(position.marketValue, gainLoss),
        gainLoss,
        gainLossPct: gainLossPct(position.marketValue, gainLoss),
        portfolioSharePct: sharePct(position.marketValue, total),
        holdings: holdings
          .map((item) => ({
            ...item,
            portfolioSharePct: sharePct(item.marketValue, total),
          }))
          .sort((left, right) => right.marketValue - left.marketValue),
      };
    })
    .sort((left, right) => right.marketValue - left.marketValue || left.assetName.localeCompare(right.assetName));
}

export function buildInvestmentAllocation(
  accounts: InvestmentAccountHoldingsSnapshot[],
  ownerMemberId: string | null,
  accountId: string | null = null,
): InvestmentAllocationSegment[] {
  const scoped = includedAccounts(accounts, ownerMemberId, accountId);
  const segments = new Map<
    InvestmentAssetClass,
    {
      assetClass: InvestmentAssetClass;
      totalMarketValue: number;
      holdingCount: number;
      positionKeys: Set<string>;
      totalGainLoss: number;
      missingGainLoss: boolean;
    }
  >();

  let totalPortfolioValue = 0;

  for (const account of scoped) {
    for (const holding of account.holdings) {
      const assetClass = resolveInvestmentAssetClass({
        assetName: holding.assetName,
        assetSymbol: holding.assetSymbol,
        storedAssetType: holding.assetType,
      });
      const current = segments.get(assetClass) ?? {
        assetClass,
        totalMarketValue: 0,
        holdingCount: 0,
        positionKeys: new Set<string>(),
        totalGainLoss: 0,
        missingGainLoss: false,
      };

      current.totalMarketValue += holding.marketValue;
      current.holdingCount += 1;
      current.positionKeys.add(positionKey(holding.assetName, holding.assetSymbol));
      if (holding.gainLoss === null) {
        current.missingGainLoss = true;
      } else {
        current.totalGainLoss += holding.gainLoss;
      }

      totalPortfolioValue += holding.marketValue;
      segments.set(assetClass, current);
    }
  }

  return [...segments.values()]
    .map((segment) => {
      const totalGainLoss = segment.missingGainLoss ? null : segment.totalGainLoss;

      return {
        assetClass: segment.assetClass,
        label: getInvestmentAssetClassLabel(segment.assetClass),
        totalMarketValue: segment.totalMarketValue,
        portfolioSharePct: sharePct(segment.totalMarketValue, totalPortfolioValue),
        positionCount: segment.positionKeys.size,
        holdingCount: segment.holdingCount,
        totalGainLoss,
        gainLossPct: gainLossPct(segment.totalMarketValue, totalGainLoss),
      };
    })
    .sort((left, right) => right.totalMarketValue - left.totalMarketValue || left.label.localeCompare(right.label));
}

export function buildInvestmentAccountMetrics(
  account: InvestmentAccountHoldingsSnapshot,
  portfolioTotalMarketValue: number,
): InvestmentAccountMetrics {
  const hasCompleteGainLoss =
    account.holdings.length > 0 && account.holdings.every((holding) => holding.gainLoss !== null);
  const totalGainLoss = hasCompleteGainLoss ? account.totalGainLoss : null;

  return {
    portfolioSharePct: sharePct(account.totalMarketValue, portfolioTotalMarketValue),
    totalInvested: impliedCostBasis(account.totalMarketValue, totalGainLoss),
    totalGainLoss,
    totalGainLossPct: gainLossPct(account.totalMarketValue, totalGainLoss),
    changeSincePrevious:
      account.previousTotalMarketValue === null
        ? null
        : account.totalMarketValue - account.previousTotalMarketValue,
  };
}

export function buildInvestmentPortfolioSummary(
  accounts: InvestmentAccountHoldingsSnapshot[],
  ownerMemberId: string | null,
): InvestmentPortfolioSummaryView {
  const scoped = includedAccounts(accounts, ownerMemberId);
  const positions = buildInvestmentPositionRows(accounts, ownerMemberId);
  const totalMarketValue = scoped.reduce((sum, account) => sum + account.totalMarketValue, 0);
  const hasCompleteGainLoss =
    scoped.length > 0
    && scoped.every((account) => account.holdings.every((holding) => holding.gainLoss !== null));
  const totalGainLoss = hasCompleteGainLoss
    ? scoped.reduce((sum, account) => sum + (account.totalGainLoss ?? 0), 0)
    : null;
  const compared = scoped.filter((account) => account.previousTotalMarketValue !== null);

  let winnersCount = 0;
  let losersCount = 0;
  let winnersGainTotal = 0;
  let losersLossTotal = 0;
  let foreignExposureValue = 0;
  let ilsExposureValue = 0;

  for (const position of positions) {
    if (position.gainLoss !== null) {
      if (position.gainLoss > 0) {
        winnersCount += 1;
        winnersGainTotal += position.gainLoss;
      } else if (position.gainLoss < 0) {
        losersCount += 1;
        losersLossTotal += position.gainLoss;
      }
    }

    const exposure = inferInvestmentCurrencyExposure({
      assetName: position.assetName,
      assetSymbol: position.securityId,
      assetClass: position.assetClass,
    });

    if (exposure === "foreign") {
      foreignExposureValue += position.marketValue;
    } else {
      ilsExposureValue += position.marketValue;
    }
  }

  const topTwoValue = positions.slice(0, 2).reduce((sum, position) => sum + position.marketValue, 0);
  const ownerTotals = new Map<string, { ownerMemberId: string; ownerDisplayName: string; totalMarketValue: number }>();
  const allAccountsTotal = accounts.reduce((sum, account) => sum + account.totalMarketValue, 0);

  for (const account of accounts) {
    if (!account.ownerMemberId) {
      continue;
    }

    const current = ownerTotals.get(account.ownerMemberId) ?? {
      ownerMemberId: account.ownerMemberId,
      ownerDisplayName: account.ownerDisplayName ?? "Unassigned",
      totalMarketValue: 0,
    };
    current.totalMarketValue += account.totalMarketValue;
    ownerTotals.set(account.ownerMemberId, current);
  }

  return {
    accountCount: scoped.length,
    positionCount: positions.length,
    totalMarketValue,
    totalInvested: impliedCostBasis(totalMarketValue, totalGainLoss),
    totalGainLoss,
    totalGainLossPct: gainLossPct(totalMarketValue, totalGainLoss),
    changeSincePrevious: compared.length > 0
      ? compared.reduce(
          (sum, account) => sum + account.totalMarketValue - (account.previousTotalMarketValue ?? 0),
          0,
        )
      : null,
    comparedAccountCount: compared.length,
    winnersCount,
    losersCount,
    winnersGainTotal,
    losersLossTotal,
    topTwoSharePct: positions.length >= 2 ? sharePct(topTwoValue, totalMarketValue) : null,
    foreignExposureValue,
    ilsExposureValue,
    foreignExposurePct: sharePct(foreignExposureValue, totalMarketValue),
    ilsExposurePct: sharePct(ilsExposureValue, totalMarketValue),
    ownerShares: [...ownerTotals.values()]
      .map((owner) => ({
        ...owner,
        sharePct: sharePct(owner.totalMarketValue, allAccountsTotal),
      }))
      .sort((left, right) => right.totalMarketValue - left.totalMarketValue),
  };
}

export function daysSinceSnapshot(snapshotDate: string, today: Date) {
  const snapshot = Date.parse(`${snapshotDate}T00:00:00Z`);

  if (Number.isNaN(snapshot)) {
    return null;
  }

  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());

  return Math.max(0, Math.round((todayUtc - snapshot) / 86_400_000));
}

export function buildInvestmentHoldingsWorkbookRows(rows: InvestmentHoldingRow[]) {
  return [
    [
      "Owner",
      "Account",
      "Asset",
      "Asset class",
      "Security number",
      "Quantity",
      "Invested (ILS)",
      "Market value (ILS)",
      "Gain/loss (ILS)",
      "Return %",
      "Portfolio %",
      "Snapshot date",
    ],
    ...rows.map((row) => [
      row.ownerDisplayName,
      row.accountDisplayName,
      row.assetName,
      row.assetClassLabel,
      row.securityId ?? "",
      row.quantity ?? "",
      row.invested === null ? "" : Number(row.invested.toFixed(2)),
      Number(row.marketValue.toFixed(2)),
      row.gainLoss === null ? "" : Number(row.gainLoss.toFixed(2)),
      row.gainLossPct === null ? "" : Number(row.gainLossPct.toFixed(2)),
      row.portfolioSharePct === null ? "" : Number(row.portfolioSharePct.toFixed(2)),
      row.snapshotDate,
    ]),
  ];
}

export function buildInvestmentExportFilename(scopeLabel: string) {
  const slug = scopeLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return `investments-${slug || "member"}.xlsx`;
}
