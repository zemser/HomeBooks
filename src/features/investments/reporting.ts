import {
  getInvestmentAssetClassLabel,
  inferInvestmentCurrencyExposure,
  resolveInvestmentAssetClass,
} from "@/features/investments/classification";
import { gainLossPct, impliedCostBasis } from "@/features/investments/holdings-table";
import type {
  InvestmentAccountHoldingsSnapshot,
  InvestmentAccountOverview,
  InvestmentAssetClass,
  InvestmentAssetMixItem,
  InvestmentCurrencyExposure,
  InvestmentCurrencyExposureItem,
  InvestmentOwnerOverview,
  InvestmentPerformanceSummary,
  InvestmentPortfolioHoldingLeader,
  InvestmentPortfolioReport,
  InvestmentPortfolioSummary,
  InvestmentTopPosition,
} from "@/features/investments/types";

function toPercentage(value: number, total: number) {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) {
    return null;
  }

  return (value / total) * 100;
}

function getConcentrationSummary(input: {
  holdingCount: number;
  topHoldingWeightPct: number | null;
  topThreeHoldingsWeightPct: number | null;
}) {
  if (input.holdingCount <= 1) {
    return {
      concentrationHint: "Single-position account",
      concentrationLevel: "watch" as const,
    };
  }

  if (input.topHoldingWeightPct === null) {
    return {
      concentrationHint: "No concentration signal yet",
      concentrationLevel: "balanced" as const,
    };
  }

  if (input.topHoldingWeightPct >= 60) {
    return {
      concentrationHint: "Very concentrated in one holding",
      concentrationLevel: "watch" as const,
    };
  }

  if (input.topHoldingWeightPct >= 40) {
    return {
      concentrationHint: "Top holding dominates",
      concentrationLevel: "watch" as const,
    };
  }

  if ((input.topThreeHoldingsWeightPct ?? 0) >= 80) {
    return {
      concentrationHint: "Most value sits in three holdings",
      concentrationLevel: "watch" as const,
    };
  }

  if (input.holdingCount >= 8 && input.topHoldingWeightPct < 25) {
    return {
      concentrationHint: "Relatively diversified mix",
      concentrationLevel: "balanced" as const,
    };
  }

  return {
    concentrationHint: "Moderate concentration",
    concentrationLevel: "balanced" as const,
  };
}

function buildAccountOverview(
  account: InvestmentAccountHoldingsSnapshot,
  portfolioMarketValue: number,
): InvestmentAccountOverview {
  const holdingsSortedByValue = [...account.holdings].sort((left, right) => {
    if (right.marketValue !== left.marketValue) {
      return right.marketValue - left.marketValue;
    }

    return left.assetName.localeCompare(right.assetName);
  });
  const topHolding = holdingsSortedByValue[0] ?? null;
  const topThreeMarketValue = holdingsSortedByValue
    .slice(0, 3)
    .reduce((sum, holding) => sum + holding.marketValue, 0);
  const holdingsWithGainLoss = account.holdings.filter((holding) => holding.gainLoss !== null);
  const holdingsWithCostBasisCount = holdingsWithGainLoss.length;
  const hasCompleteGainLoss =
    account.holdings.length > 0 && holdingsWithGainLoss.length === account.holdings.length;
  const totalGainLoss = hasCompleteGainLoss ? account.totalGainLoss : null;
  const totalCostBasis = impliedCostBasis(account.totalMarketValue, totalGainLoss);
  const portfolioSharePct = toPercentage(account.totalMarketValue, portfolioMarketValue);
  const topHoldingWeightPct = topHolding
    ? toPercentage(topHolding.marketValue, account.totalMarketValue)
    : null;
  const topThreeHoldingsWeightPct = toPercentage(topThreeMarketValue, account.totalMarketValue);
  const totalGainLossPct = gainLossPct(account.totalMarketValue, totalGainLoss);
  const concentration = getConcentrationSummary({
    holdingCount: account.holdingCount,
    topHoldingWeightPct,
    topThreeHoldingsWeightPct,
  });

  return {
    accountId: account.accountId,
    accountDisplayName: account.accountDisplayName,
    ownerDisplayName: account.ownerDisplayName,
    sourceName: account.sourceName,
    snapshotDate: account.snapshotDate,
    importCreatedAt: account.importCreatedAt,
    holdingCount: account.holdingCount,
    holdingsWithCostBasisCount,
    totalMarketValue: account.totalMarketValue,
    totalCostBasis,
    totalGainLoss,
    totalGainLossPct,
    portfolioSharePct,
    topHoldingName: topHolding?.assetName ?? null,
    topHoldingSymbol: topHolding?.assetSymbol ?? null,
    topHoldingMarketValue: topHolding?.marketValue ?? null,
    topHoldingWeightPct,
    topThreeHoldingsWeightPct,
    concentrationHint: concentration.concentrationHint,
    concentrationLevel: concentration.concentrationLevel,
  };
}

function compareSnapshotDate(left: string, right: string) {
  return left.localeCompare(right);
}

function normalizePortfolioPositionName(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US");
}

function normalizePortfolioPositionSymbol(value: string | null) {
  return value?.trim().toLocaleLowerCase("en-US") ?? "";
}

function buildPortfolioPositionKey(input: {
  assetName: string;
  assetSymbol: string | null;
}) {
  const normalizedSymbol = normalizePortfolioPositionSymbol(input.assetSymbol);

  if (normalizedSymbol) {
    return `symbol:${normalizedSymbol}`;
  }

  return `name:${normalizePortfolioPositionName(input.assetName)}`;
}

function buildAssetMix(
  accounts: InvestmentAccountHoldingsSnapshot[],
  portfolioMarketValue: number,
): InvestmentAssetMixItem[] {
  const mixByClass = new Map<
    InvestmentAssetClass,
    {
      assetClass: InvestmentAssetClass;
      totalMarketValue: number;
      totalGainLoss: number | null;
      missingGainLoss: boolean;
      holdingCount: number;
      estimatedHoldingCount: number;
      positionKeys: Set<string>;
      accountIds: Set<string>;
    }
  >();

  for (const account of accounts) {
    for (const holding of account.holdings) {
      const assetClass = resolveInvestmentAssetClass({
        assetName: holding.assetName,
        assetSymbol: holding.assetSymbol,
        storedAssetType: holding.assetType,
      });
      const current = mixByClass.get(assetClass) ?? {
        assetClass,
        totalMarketValue: 0,
        totalGainLoss: null,
        missingGainLoss: false,
        holdingCount: 0,
        estimatedHoldingCount: 0,
        positionKeys: new Set<string>(),
        accountIds: new Set<string>(),
      };

      current.totalMarketValue += holding.marketValue;
      if (holding.gainLoss === null) {
        current.missingGainLoss = true;
      } else {
        current.totalGainLoss = (current.totalGainLoss ?? 0) + holding.gainLoss;
      }
      current.holdingCount += 1;
      current.positionKeys.add(
        buildPortfolioPositionKey({
          assetName: holding.assetName,
          assetSymbol: holding.assetSymbol,
        }),
      );
      current.accountIds.add(account.accountId);

      if (holding.assetTypeSource === "estimated") {
        current.estimatedHoldingCount += 1;
      }

      mixByClass.set(assetClass, current);
    }
  }

  return [...mixByClass.values()]
    .map((item) => {
      const totalGainLoss = item.missingGainLoss ? null : item.totalGainLoss;

      return {
        assetClass: item.assetClass,
        assetClassLabel: getInvestmentAssetClassLabel(item.assetClass),
        totalMarketValue: item.totalMarketValue,
        totalGainLoss,
        totalGainLossPct: gainLossPct(item.totalMarketValue, totalGainLoss),
        portfolioSharePct: toPercentage(item.totalMarketValue, portfolioMarketValue),
        holdingCount: item.holdingCount,
        positionCount: item.positionKeys.size,
        accountCount: item.accountIds.size,
        estimatedHoldingCount: item.estimatedHoldingCount,
      };
    })
    .sort((left, right) => {
      if (right.totalMarketValue !== left.totalMarketValue) {
        return right.totalMarketValue - left.totalMarketValue;
      }

      return left.assetClassLabel.localeCompare(right.assetClassLabel);
    });
}

function buildCurrencyExposure(
  topPositions: InvestmentTopPosition[],
  portfolioMarketValue: number,
): InvestmentCurrencyExposureItem[] {
  const buckets = new Map<
    InvestmentCurrencyExposure,
    {
      exposure: InvestmentCurrencyExposure;
      label: string;
      totalMarketValue: number;
      positionCount: number;
    }
  >();

  for (const position of topPositions) {
    const exposure = inferInvestmentCurrencyExposure({
      assetName: position.assetName,
      assetSymbol: position.assetSymbol,
      assetClass: position.assetClass,
    });
    const current = buckets.get(exposure) ?? {
      exposure,
      label: exposure === "foreign" ? "Foreign / USD" : "ILS",
      totalMarketValue: 0,
      positionCount: 0,
    };

    current.totalMarketValue += position.totalMarketValue;
    current.positionCount += 1;
    buckets.set(exposure, current);
  }

  return [...buckets.values()]
    .map((item) => ({
      ...item,
      portfolioSharePct: toPercentage(item.totalMarketValue, portfolioMarketValue),
    }))
    .sort((left, right) => right.totalMarketValue - left.totalMarketValue);
}

function buildPerformanceSummary(
  topPositions: InvestmentTopPosition[],
): InvestmentPerformanceSummary {
  let gainersCount = 0;
  let losersCount = 0;
  let flatCount = 0;
  let gainersTotalGain = 0;
  let losersTotalLoss = 0;
  const gainers: InvestmentTopPosition[] = [];
  const drags: InvestmentTopPosition[] = [];

  for (const position of topPositions) {
    if (position.totalGainLoss === null) {
      continue;
    }

    if (position.totalGainLoss > 0) {
      gainersCount += 1;
      gainersTotalGain += position.totalGainLoss;
      gainers.push(position);
    } else if (position.totalGainLoss < 0) {
      losersCount += 1;
      losersTotalLoss += position.totalGainLoss;
      drags.push(position);
    } else {
      flatCount += 1;
    }
  }

  gainers.sort((left, right) => (right.totalGainLoss ?? 0) - (left.totalGainLoss ?? 0));
  drags.sort((left, right) => (left.totalGainLoss ?? 0) - (right.totalGainLoss ?? 0));

  return {
    gainersCount,
    losersCount,
    flatCount,
    gainersTotalGain,
    losersTotalLoss,
    topGainers: gainers.slice(0, 3),
    topDrags: drags.slice(0, 3),
  };
}

function buildOwnerOverviews(
  accounts: InvestmentAccountHoldingsSnapshot[],
  portfolioMarketValue: number,
): InvestmentOwnerOverview[] {
  const owners = new Map<
    string,
    {
      ownerKey: string;
      ownerMemberId: string | null;
      ownerDisplayName: string;
      accountCount: number;
      holdingCount: number;
      totalMarketValue: number;
      totalGainLoss: number | null;
      missingGainLoss: boolean;
      latestSnapshotDate: string | null;
      assetClassMarketValue: Map<InvestmentAssetClass, number>;
    }
  >();

  for (const account of accounts) {
    const ownerKey = account.ownerMemberId ?? "unassigned";
    const current = owners.get(ownerKey) ?? {
      ownerKey,
      ownerMemberId: account.ownerMemberId,
      ownerDisplayName: account.ownerDisplayName ?? "Unassigned",
      accountCount: 0,
      holdingCount: 0,
      totalMarketValue: 0,
      totalGainLoss: null,
      missingGainLoss: false,
      latestSnapshotDate: null,
      assetClassMarketValue: new Map<InvestmentAssetClass, number>(),
    };

    current.accountCount += 1;
    current.holdingCount += account.holdingCount;
    current.totalMarketValue += account.totalMarketValue;

    if (
      !current.latestSnapshotDate
      || compareSnapshotDate(account.snapshotDate, current.latestSnapshotDate) > 0
    ) {
      current.latestSnapshotDate = account.snapshotDate;
    }

    for (const holding of account.holdings) {
      const assetClass = resolveInvestmentAssetClass({
        assetName: holding.assetName,
        assetSymbol: holding.assetSymbol,
        storedAssetType: holding.assetType,
      });

      current.assetClassMarketValue.set(
        assetClass,
        (current.assetClassMarketValue.get(assetClass) ?? 0) + holding.marketValue,
      );

      if (holding.gainLoss === null) {
        current.missingGainLoss = true;
      } else {
        current.totalGainLoss = (current.totalGainLoss ?? 0) + holding.gainLoss;
      }
    }

    owners.set(ownerKey, current);
  }

  return [...owners.values()]
    .map((owner) => {
      let dominantAssetClass: InvestmentAssetClass | null = null;
      let dominantAssetClassValue = 0;

      for (const [assetClass, totalMarketValue] of owner.assetClassMarketValue) {
        if (totalMarketValue > dominantAssetClassValue) {
          dominantAssetClass = assetClass;
          dominantAssetClassValue = totalMarketValue;
        }
      }

      const totalGainLoss = owner.missingGainLoss ? null : owner.totalGainLoss;

      return {
        ownerKey: owner.ownerKey,
        ownerMemberId: owner.ownerMemberId,
        ownerDisplayName: owner.ownerDisplayName,
        accountCount: owner.accountCount,
        holdingCount: owner.holdingCount,
        totalMarketValue: owner.totalMarketValue,
        totalGainLoss,
        totalGainLossPct: gainLossPct(owner.totalMarketValue, totalGainLoss),
        portfolioSharePct: toPercentage(owner.totalMarketValue, portfolioMarketValue),
        latestSnapshotDate: owner.latestSnapshotDate,
        dominantAssetClass,
        dominantAssetClassLabel: dominantAssetClass
          ? getInvestmentAssetClassLabel(dominantAssetClass)
          : null,
        dominantAssetClassSharePct: dominantAssetClass
          ? toPercentage(dominantAssetClassValue, owner.totalMarketValue)
          : null,
      };
    })
    .sort((left, right) => {
      if (right.totalMarketValue !== left.totalMarketValue) {
        return right.totalMarketValue - left.totalMarketValue;
      }

      return left.ownerDisplayName.localeCompare(right.ownerDisplayName);
    });
}

function buildTopPositions(
  accounts: InvestmentAccountHoldingsSnapshot[],
  portfolioMarketValue: number,
): InvestmentTopPosition[] {
  const positions = new Map<
    string,
    {
      positionKey: string;
      assetName: string;
      assetSymbol: string | null;
      assetClass: InvestmentAssetClass;
      displayMarketValue: number;
      totalMarketValue: number;
      totalGainLoss: number | null;
      missingGainLoss: boolean;
      accountIds: Set<string>;
    }
  >();

  for (const account of accounts) {
    for (const holding of account.holdings) {
      const positionKey = buildPortfolioPositionKey({
        assetName: holding.assetName,
        assetSymbol: holding.assetSymbol,
      });
      const assetClass = resolveInvestmentAssetClass({
        assetName: holding.assetName,
        assetSymbol: holding.assetSymbol,
        storedAssetType: holding.assetType,
      });
      const current = positions.get(positionKey) ?? {
        positionKey,
        assetName: holding.assetName,
        assetSymbol: holding.assetSymbol,
        assetClass,
        displayMarketValue: holding.marketValue,
        totalMarketValue: 0,
        totalGainLoss: null,
        missingGainLoss: false,
        accountIds: new Set<string>(),
      };

      if (holding.marketValue > current.displayMarketValue) {
        current.assetName = holding.assetName;
        current.displayMarketValue = holding.marketValue;
      }

      if (!current.assetSymbol && holding.assetSymbol) {
        current.assetSymbol = holding.assetSymbol;
      }

      current.totalMarketValue += holding.marketValue;
      if (holding.gainLoss === null) {
        current.missingGainLoss = true;
      } else {
        current.totalGainLoss = (current.totalGainLoss ?? 0) + holding.gainLoss;
      }
      current.accountIds.add(account.accountId);

      if (current.assetClass === "other" && assetClass !== "other") {
        current.assetClass = assetClass;
      }

      positions.set(positionKey, current);
    }
  }

  return [...positions.values()]
    .map((position) => {
      const totalGainLoss = position.missingGainLoss ? null : position.totalGainLoss;

      return {
        positionKey: position.positionKey,
        assetName: position.assetName,
        assetSymbol: position.assetSymbol,
        assetClass: position.assetClass,
        assetClassLabel: getInvestmentAssetClassLabel(position.assetClass),
        totalMarketValue: position.totalMarketValue,
        totalGainLoss,
        totalGainLossPct: gainLossPct(position.totalMarketValue, totalGainLoss),
        portfolioSharePct: toPercentage(position.totalMarketValue, portfolioMarketValue),
        accountCount: position.accountIds.size,
      };
    })
    .sort((left, right) => {
      if (right.totalMarketValue !== left.totalMarketValue) {
        return right.totalMarketValue - left.totalMarketValue;
      }

      return left.assetName.localeCompare(right.assetName);
    });
}

function buildPortfolioSummary(
  accounts: InvestmentAccountHoldingsSnapshot[],
  accountOverviews: InvestmentAccountOverview[],
): InvestmentPortfolioSummary {
  let holdingCount = 0;
  let holdingsWithCostBasisCount = 0;
  let estimatedAssetTypeCount = 0;
  let totalMarketValue = 0;
  let totalGainLossSum = 0;
  let missingGainLoss = false;
  let oldestSnapshotDate: string | null = null;
  let latestSnapshotDate: string | null = null;
  let topHolding: InvestmentPortfolioHoldingLeader | null = null;

  for (const account of accounts) {
    holdingCount += account.holdingCount;
    totalMarketValue += account.totalMarketValue;

    if (!oldestSnapshotDate || compareSnapshotDate(account.snapshotDate, oldestSnapshotDate) < 0) {
      oldestSnapshotDate = account.snapshotDate;
    }

    if (!latestSnapshotDate || compareSnapshotDate(account.snapshotDate, latestSnapshotDate) > 0) {
      latestSnapshotDate = account.snapshotDate;
    }

    for (const holding of account.holdings) {
      if (holding.gainLoss !== null) {
        holdingsWithCostBasisCount += 1;
        totalGainLossSum += holding.gainLoss;
      } else {
        missingGainLoss = true;
      }

      if (holding.assetTypeSource === "estimated") {
        estimatedAssetTypeCount += 1;
      }

      if (!topHolding || holding.marketValue > topHolding.marketValue) {
        topHolding = {
          accountId: account.accountId,
          accountDisplayName: account.accountDisplayName,
          assetName: holding.assetName,
          assetSymbol: holding.assetSymbol,
          marketValue: holding.marketValue,
          portfolioWeightPct: null,
        };
      }
    }
  }

  if (topHolding) {
    topHolding = {
      ...topHolding,
      portfolioWeightPct: toPercentage(topHolding.marketValue, totalMarketValue),
    };
  }

  const largestAccount = accountOverviews[0]
    ? {
        accountId: accountOverviews[0].accountId,
        accountDisplayName: accountOverviews[0].accountDisplayName,
        totalMarketValue: accountOverviews[0].totalMarketValue,
        portfolioSharePct: accountOverviews[0].portfolioSharePct,
      }
    : null;
  const totalGainLoss =
    holdingCount > 0 && !missingGainLoss ? totalGainLossSum : null;
  const totalCostBasis = impliedCostBasis(totalMarketValue, totalGainLoss);
  const totalGainLossPct = gainLossPct(totalMarketValue, totalGainLoss);

  return {
    accountCount: accounts.length,
    holdingCount,
    holdingsWithCostBasisCount,
    totalMarketValue,
    totalCostBasis,
    totalGainLoss,
    totalGainLossPct,
    oldestSnapshotDate,
    latestSnapshotDate,
    estimatedAssetTypeCount,
    largestAccount,
    topHolding,
  };
}

export function buildInvestmentPortfolioReport(
  accounts: InvestmentAccountHoldingsSnapshot[],
): InvestmentPortfolioReport {
  const portfolioMarketValue = accounts.reduce(
    (sum, account) => sum + account.totalMarketValue,
    0,
  );
  const assetMix = buildAssetMix(accounts, portfolioMarketValue);
  const ownerOverviews = buildOwnerOverviews(accounts, portfolioMarketValue);
  const topPositions = buildTopPositions(accounts, portfolioMarketValue);
  const currencyExposure = buildCurrencyExposure(topPositions, portfolioMarketValue);
  const performance = buildPerformanceSummary(topPositions);
  const accountOverviews = accounts
    .map((account) => buildAccountOverview(account, portfolioMarketValue))
    .sort((left, right) => {
      if (right.totalMarketValue !== left.totalMarketValue) {
        return right.totalMarketValue - left.totalMarketValue;
      }

      return left.accountDisplayName.localeCompare(right.accountDisplayName);
    });

  return {
    summary: buildPortfolioSummary(accounts, accountOverviews),
    assetMix,
    currencyExposure,
    performance,
    ownerOverviews,
    topPositions,
    accountOverviews,
  };
}
