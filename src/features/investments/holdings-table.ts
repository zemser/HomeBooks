import {
  getInvestmentAssetClassLabel,
  resolveInvestmentAssetClass,
} from "@/features/investments/classification";
import type {
  InvestmentAccountHoldingsSnapshot,
  InvestmentAssetClass,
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

// Gain/loss is stored in ILS while legacy cost_basis rows can mix agorot/USD,
// so ILS invested amount and return percentage are derived from ILS value and gain.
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

export type InvestmentOwnerShare = {
  ownerMemberId: string;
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
  singleSnapshotDate: string | null;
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
  const ownerAccounts = includedAccounts(accounts, ownerMemberId);
  const portfolioTotal = ownerAccounts.reduce((sum, account) => sum + account.totalMarketValue, 0);
  const scopedAccounts = includedAccounts(accounts, ownerMemberId, accountId);

  const positions = new Map<
    string,
    Omit<InvestmentPositionRow, "invested" | "gainLossPct" | "portfolioSharePct" | "holdings"> & {
      displayMarketValue: number;
      missingGainLoss: boolean;
      missingQuantity: boolean;
      holdings: Omit<InvestmentPositionHolding, "portfolioSharePct">[];
    }
  >();

  for (const account of scopedAccounts) {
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
        displayMarketValue: holding.marketValue,
        quantity: null,
        marketValue: 0,
        gainLoss: null,
        missingGainLoss: false,
        missingQuantity: false,
        holdings: [],
      };

      if (holding.marketValue > position.displayMarketValue) {
        position.assetName = holding.assetName;
        position.displayMarketValue = holding.marketValue;
      }

      if (position.assetClass === "other" && assetClass !== "other") {
        position.assetClass = assetClass;
      }

      position.marketValue += holding.marketValue;
      if (holding.quantity === null) {
        position.missingQuantity = true;
      } else {
        position.quantity = (position.quantity ?? 0) + holding.quantity;
      }
      if (holding.gainLoss === null) {
        position.missingGainLoss = true;
      } else {
        position.gainLoss = (position.gainLoss ?? 0) + holding.gainLoss;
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

  return [...positions.values()]
    .map((position) => {
      const gainLoss = position.missingGainLoss ? null : position.gainLoss;
      const quantity = position.missingQuantity ? null : position.quantity;

      return {
        key: position.key,
        assetName: position.assetName,
        securityId: position.securityId,
        assetType: position.assetType,
        assetClass: position.assetClass,
        quantity,
        invested: impliedCostBasis(position.marketValue, gainLoss),
        marketValue: position.marketValue,
        gainLoss,
        gainLossPct: gainLossPct(position.marketValue, gainLoss),
        portfolioSharePct: sharePct(position.marketValue, portfolioTotal),
        holdings: position.holdings
          .map((holding) => ({
            ...holding,
            portfolioSharePct: sharePct(holding.marketValue, portfolioTotal),
          }))
          .sort((left, right) => right.marketValue - left.marketValue),
      };
    })
    .sort((left, right) => right.marketValue - left.marketValue || left.assetName.localeCompare(right.assetName));
}

export function buildInvestmentAccountMetrics(
  account: InvestmentAccountHoldingsSnapshot,
  portfolioTotalMarketValue: number,
): InvestmentAccountMetrics {
  const hasCompleteGainLoss =
    account.holdings.length > 0
    && account.holdings.every((holding) => holding.gainLoss !== null);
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

export function buildInvestmentOwnerShares(
  accounts: InvestmentAccountHoldingsSnapshot[],
): Map<string, InvestmentOwnerShare> {
  const total = accounts.reduce((sum, account) => sum + account.totalMarketValue, 0);
  const totalsByOwner = new Map<string, number>();

  for (const account of accounts) {
    if (!account.ownerMemberId) {
      continue;
    }

    totalsByOwner.set(
      account.ownerMemberId,
      (totalsByOwner.get(account.ownerMemberId) ?? 0) + account.totalMarketValue,
    );
  }

  const shares = new Map<string, InvestmentOwnerShare>();
  for (const [ownerMemberId, ownerTotal] of totalsByOwner) {
    shares.set(ownerMemberId, {
      ownerMemberId,
      totalMarketValue: ownerTotal,
      sharePct: sharePct(ownerTotal, total),
    });
  }

  return shares;
}

export function buildInvestmentPortfolioSummary(
  accounts: InvestmentAccountHoldingsSnapshot[],
  ownerMemberId: string | null,
): InvestmentPortfolioSummaryView {
  const scoped = includedAccounts(accounts, ownerMemberId);
  const totalMarketValue = scoped.reduce((sum, account) => sum + account.totalMarketValue, 0);
  const hasCompleteGainLoss =
    scoped.length > 0
    && scoped.every((account) => account.holdings.every((holding) => holding.gainLoss !== null));
  const totalGainLoss = hasCompleteGainLoss
    ? scoped.reduce((sum, account) => sum + (account.totalGainLoss ?? 0), 0)
    : null;
  const compared = scoped.filter((account) => account.previousTotalMarketValue !== null);
  const positionKeys = new Set<string>();
  const snapshotDates = new Set<string>();

  for (const account of scoped) {
    if (account.snapshotDate) {
      snapshotDates.add(account.snapshotDate);
    }
    for (const holding of account.holdings) {
      positionKeys.add(positionKey(holding.assetName, holding.assetSymbol));
    }
  }

  return {
    accountCount: scoped.length,
    positionCount: positionKeys.size,
    totalMarketValue,
    totalInvested: impliedCostBasis(totalMarketValue, totalGainLoss),
    totalGainLoss,
    totalGainLossPct: gainLossPct(totalMarketValue, totalGainLoss),
    changeSincePrevious:
      compared.length > 0
        ? compared.reduce(
            (sum, account) => sum + account.totalMarketValue - (account.previousTotalMarketValue ?? 0),
            0,
          )
        : null,
    comparedAccountCount: compared.length,
    singleSnapshotDate: snapshotDates.size === 1 ? [...snapshotDates][0] ?? null : null,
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

export function isInvestmentAccountStale(snapshotDate: string, today: Date) {
  const days = daysSinceSnapshot(snapshotDate, today);
  return days !== null && days > INVESTMENT_ACCOUNT_STALE_AFTER_DAYS;
}

export function countStaleInvestmentAccounts(
  accounts: Pick<InvestmentAccountHoldingsSnapshot, "snapshotDate">[],
  today: Date,
) {
  return accounts.filter((account) => isInvestmentAccountStale(account.snapshotDate, today)).length;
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
      row.quantity === null ? "" : row.quantity,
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
