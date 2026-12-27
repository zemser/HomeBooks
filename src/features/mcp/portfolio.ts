import { asc, eq } from "drizzle-orm";
import { z } from "zod/v4";

import type { DbExecutor } from "@/db";
import { importSources, investmentAccounts, users, workspaceMembers } from "@/db/schema";
import {
  daysSinceSnapshot,
  INVESTMENT_ACCOUNT_STALE_AFTER_DAYS,
  isInvestmentAccountStale,
} from "@/features/investments/holdings-table";
import { listInvestmentAccountHoldings } from "@/features/investments/persistence";
import { buildInvestmentPortfolioReport } from "@/features/investments/reporting";
import type { InvestmentAccountHoldingsSnapshot } from "@/features/investments/types";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { maskDigitRuns, maskNullableDigitRuns } from "./masking";
import { McpToolError } from "./tool-error";

export const accountsArgs = z.object({}).strict();
export const portfolioArgs = z.object({
  ownerMemberId: z.uuid().optional(),
  accountId: z.uuid().optional(),
}).strict();
export type McpPortfolioArgs = z.infer<typeof portfolioArgs>;

export type McpAccountFreshness = {
  accountId: string;
  displayName: string;
  ownerMemberId: string | null;
  ownerName: string | null;
  source: string | null;
  latestSnapshotDate: string | null;
  daysSinceSnapshot: number | null;
  isStale: boolean;
  holdingCount: number;
  totalMarketValue: number | null;
};

export type McpInvestmentAccountRow = Pick<
  McpAccountFreshness,
  "accountId" | "displayName" | "ownerMemberId" | "ownerName" | "source"
>;

export function resolveMemberName(override: string | null, userDisplayName: string | null) {
  return override?.trim() || userDisplayName?.trim() || null;
}

export function listMcpMemberNames(context: CurrentWorkspaceContext, db: DbExecutor) {
  return db
    .select({
      id: workspaceMembers.id,
      displayNameOverride: workspaceMembers.displayNameOverride,
      userDisplayName: users.displayName,
    })
    .from(workspaceMembers)
    .leftJoin(users, eq(users.id, workspaceMembers.userId))
    .where(eq(workspaceMembers.workspaceId, context.workspaceId))
    .then((rows) => new Map(rows.map((row) => [row.id, resolveMemberName(row.displayNameOverride, row.userDisplayName)])));
}

async function listMcpInvestmentAccountRows(
  context: CurrentWorkspaceContext,
  db: DbExecutor,
): Promise<McpInvestmentAccountRow[]> {
  const rows = await db
    .select({
      accountId: investmentAccounts.id,
      displayName: investmentAccounts.displayName,
      ownerMemberId: investmentAccounts.ownerMemberId,
      ownerDisplayNameOverride: workspaceMembers.displayNameOverride,
      ownerUserDisplayName: users.displayName,
      source: importSources.name,
    })
    .from(investmentAccounts)
    .leftJoin(importSources, eq(importSources.id, investmentAccounts.importSourceId))
    .leftJoin(workspaceMembers, eq(workspaceMembers.id, investmentAccounts.ownerMemberId))
    .leftJoin(users, eq(users.id, workspaceMembers.userId))
    .where(eq(investmentAccounts.workspaceId, context.workspaceId))
    .orderBy(asc(investmentAccounts.displayName));
  return rows.map((row) => ({
    accountId: row.accountId,
    displayName: row.displayName,
    ownerMemberId: row.ownerMemberId,
    ownerName: resolveMemberName(row.ownerDisplayNameOverride, row.ownerUserDisplayName),
    source: row.source,
  }));
}

function compareOwnerThenName(left: McpAccountFreshness, right: McpAccountFreshness) {
  if (left.ownerName !== right.ownerName) {
    if (left.ownerName === null) return 1;
    if (right.ownerName === null) return -1;
    return left.ownerName.localeCompare(right.ownerName);
  }
  return left.displayName.localeCompare(right.displayName);
}

export function buildMcpAccountFreshness(
  accounts: McpInvestmentAccountRow[],
  snapshots: InvestmentAccountHoldingsSnapshot[],
  today: Date,
): McpAccountFreshness[] {
  const snapshotByAccountId = new Map(snapshots.map((snapshot) => [snapshot.accountId, snapshot]));
  return accounts
    .map((account) => {
      const snapshot = snapshotByAccountId.get(account.accountId);
      return {
        accountId: account.accountId,
        displayName: maskDigitRuns(account.displayName),
        ownerMemberId: account.ownerMemberId,
        ownerName: maskNullableDigitRuns(account.ownerName),
        source: maskNullableDigitRuns(account.source),
        latestSnapshotDate: snapshot?.snapshotDate ?? null,
        daysSinceSnapshot: snapshot ? daysSinceSnapshot(snapshot.snapshotDate, today) : null,
        isStale: snapshot ? isInvestmentAccountStale(snapshot.snapshotDate, today) : true,
        holdingCount: snapshot?.holdingCount ?? 0,
        totalMarketValue: snapshot?.totalMarketValue ?? null,
      };
    })
    .sort(compareOwnerThenName);
}

export async function listMcpAccounts(context: CurrentWorkspaceContext, db: DbExecutor, today: Date) {
  const [accounts, snapshots] = await Promise.all([
    listMcpInvestmentAccountRows(context, db),
    listInvestmentAccountHoldings(context, db),
  ]);
  return {
    workspaceCurrency: context.baseCurrency,
    staleAfterDays: INVESTMENT_ACCOUNT_STALE_AFTER_DAYS,
    asOf: today.toISOString(),
    accounts: buildMcpAccountFreshness(accounts, snapshots, today),
  };
}

function toAllocationPercent(value: number, total: number) {
  return total > 0 ? (value / total) * 100 : null;
}

export function buildMcpPortfolio(input: {
  snapshots: InvestmentAccountHoldingsSnapshot[];
  args: McpPortfolioArgs;
  knownMemberIds: Set<string>;
  knownAccountIds: Set<string>;
  workspaceCurrency: string;
  today: Date;
}) {
  const { snapshots, args } = input;
  if (
    (args.ownerMemberId && !input.knownMemberIds.has(args.ownerMemberId))
    || (args.accountId && !input.knownAccountIds.has(args.accountId))
  ) {
    throw new McpToolError("Unknown owner or account");
  }
  const report = buildInvestmentPortfolioReport(snapshots);
  const accountShareById = new Map(
    report.accountOverviews.map((account) => [account.accountId, account.portfolioSharePct]),
  );
  const accounts = snapshots
    .filter((snapshot) =>
      (!args.ownerMemberId || snapshot.ownerMemberId === args.ownerMemberId)
      && (!args.accountId || snapshot.accountId === args.accountId))
    .sort((left, right) => right.totalMarketValue - left.totalMarketValue)
    .map((snapshot) => ({
      accountId: snapshot.accountId,
      displayName: maskDigitRuns(snapshot.accountDisplayName),
      ownerName: maskNullableDigitRuns(snapshot.ownerDisplayName),
      snapshotDate: snapshot.snapshotDate,
      totalMarketValue: snapshot.totalMarketValue,
      allocationPercent: accountShareById.get(snapshot.accountId) ?? null,
      holdings: snapshot.holdings.map((holding) => ({
        assetName: maskDigitRuns(holding.assetName),
        assetSymbol: holding.assetSymbol,
        assetType: holding.assetType,
        marketValue: holding.marketValue,
        marketValueCurrency: holding.marketValueCurrency,
        normalizedMarketValue: holding.normalizedMarketValue,
        allocationPercent: toAllocationPercent(holding.marketValue, snapshot.totalMarketValue),
      })),
    }));

  return {
    workspaceCurrency: input.workspaceCurrency,
    asOf: input.today.toISOString(),
    filter: { ownerMemberId: args.ownerMemberId ?? null, accountId: args.accountId ?? null },
    household: {
      totalMarketValue: report.summary.totalMarketValue,
      accountCount: report.summary.accountCount,
    },
    owners: report.ownerOverviews.map((owner) => ({
      ownerMemberId: owner.ownerMemberId,
      ownerName: owner.ownerMemberId ? maskDigitRuns(owner.ownerDisplayName) : null,
      accountCount: owner.accountCount,
      holdingCount: owner.holdingCount,
      totalMarketValue: owner.totalMarketValue,
      allocationPercent: owner.portfolioSharePct,
      latestSnapshotDate: owner.latestSnapshotDate,
    })),
    accounts,
    assetMix: report.assetMix.map((item) => ({
      assetClass: item.assetClass,
      label: item.assetClassLabel,
      totalMarketValue: item.totalMarketValue,
      allocationPercent: item.portfolioSharePct,
      holdingCount: item.holdingCount,
    })),
    currencyExposure: report.currencyExposure.map((item) => ({
      exposure: item.exposure,
      label: item.label,
      totalMarketValue: item.totalMarketValue,
      allocationPercent: item.portfolioSharePct,
    })),
  };
}

export async function getMcpPortfolio(
  context: CurrentWorkspaceContext,
  db: DbExecutor,
  args: McpPortfolioArgs,
  today: Date,
) {
  const [snapshots, members, accounts] = await Promise.all([
    listInvestmentAccountHoldings(context, db),
    listMcpMemberNames(context, db),
    db.select({ id: investmentAccounts.id })
      .from(investmentAccounts)
      .where(eq(investmentAccounts.workspaceId, context.workspaceId)),
  ]);
  return buildMcpPortfolio({
    snapshots,
    args,
    knownMemberIds: new Set(members.keys()),
    knownAccountIds: new Set(accounts.map((account) => account.id)),
    workspaceCurrency: context.baseCurrency,
    today,
  });
}
