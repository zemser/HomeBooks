import { and, eq, gte, isNull, lt, sql } from "drizzle-orm";

import { getDb, type DbExecutor } from "@/db";
import {
  imports,
  transactionClassifications,
  transactions,
} from "@/db/schema";
import {
  getMonthlyReport,
  normalizeMonthInput,
} from "@/features/reporting/monthly-report";
import { deriveRecurringMonthStatus } from "@/features/home/recurring-status";
import type {
  AppShellSnapshot,
  WorkspaceHomeActivitySnapshot,
  WorkspaceHomeImportActivity,
  WorkspaceHomeInvestmentSnapshot,
  WorkspaceHomePrimarySnapshot,
  WorkspaceHomeRecurringStatus,
  WorkspaceHomeReportingSnapshot,
} from "@/features/home/types";
import { listSavedImports } from "@/features/imports/persistence";
import {
  buildInvestmentPortfolioSummary,
  countStaleInvestmentAccounts,
} from "@/features/investments/holdings-table";
import { listInvestmentAccountHoldings } from "@/features/investments/persistence";
import {
  listGeneratedManualEntries,
  listRecurringEntries,
} from "@/features/recurring/service";
import { currentMonthString } from "@/features/recurring/utils";
import {
  runWithWorkspaceDatabaseUser,
  type CurrentWorkspaceContext,
} from "@/features/workspaces/current-context";
import {
  countActiveWorkspaceMembers,
  listWorkspaceMembersForSettings,
} from "@/features/workspaces/members";
import { addMonths, monthKey } from "@/lib/dates/months";

async function getWorkspaceName(context: CurrentWorkspaceContext) {
  return context.workspaceName ?? "Workspace";
}

async function getReviewQueueCount(
  context: CurrentWorkspaceContext,
  db: DbExecutor = getDb(),
) {
  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
    })
    .from(transactions)
    .leftJoin(
      transactionClassifications,
      eq(transactionClassifications.transactionId, transactions.id),
    )
    .where(
      and(
        eq(transactions.workspaceId, context.workspaceId),
        isNull(transactionClassifications.id),
      ),
    );

  return Number(row?.count ?? 0);
}

async function listLatestBankImports(
  context: CurrentWorkspaceContext,
  input: { month?: string } = {},
  limit = 3,
  db: DbExecutor = getDb(),
): Promise<WorkspaceHomeImportActivity[]> {
  const selectedMonth = input.month ? normalizeMonthInput(input.month) : null;

  if (!selectedMonth) {
    return (await listSavedImports(context, { type: "bank" }, db)).slice(0, limit);
  }

  const nextMonth = monthKey(addMonths(new Date(`${selectedMonth}T00:00:00.000Z`), 1));
  const [recentImports, matchingImportRows] = await Promise.all([
    listSavedImports(context, { type: "bank" }, db),
    db
      .selectDistinct({ importId: transactions.importId })
      .from(transactions)
      .where(
        and(
          eq(transactions.workspaceId, context.workspaceId),
          gte(transactions.transactionDate, selectedMonth),
          lt(transactions.transactionDate, nextMonth),
        ),
      ),
  ]);
  const matchingImportIds = new Set(matchingImportRows.map((row) => row.importId));

  return recentImports
    .filter((item) => matchingImportIds.has(item.id))
    .slice(0, limit);
}

export async function getAppShellSnapshot(
  context: CurrentWorkspaceContext,
  db: DbExecutor = getDb(),
): Promise<AppShellSnapshot> {
  return runWithWorkspaceDatabaseUser(context, async () => {
    const [reviewQueueCount, activeMemberCount] = await Promise.all([
      getReviewQueueCount(context, db),
      countActiveWorkspaceMembers(context.workspaceId, db),
    ]);
    return { reviewQueueCount, activeMemberCount };
  });
}

export async function getWorkspaceHomePrimarySnapshot(
  context: CurrentWorkspaceContext,
  db: DbExecutor = getDb(),
): Promise<WorkspaceHomePrimarySnapshot> {
  return runWithWorkspaceDatabaseUser(context, async () => {
    const [workspaceName, members, importCount, latestTransactionRow, reviewQueueCount] =
      await Promise.all([
      getWorkspaceName(context),
      listWorkspaceMembersForSettings(context, db),
      db.$count(
        imports,
        and(
          eq(imports.workspaceId, context.workspaceId),
          eq(imports.type, "bank"),
        ),
      ),
      db
        .select({
          latestTransactionDate: sql<string | null>`max(${transactions.transactionDate})::text`,
        })
        .from(transactions)
        .where(eq(transactions.workspaceId, context.workspaceId))
        .then((rows) => rows[0] ?? null),
      getReviewQueueCount(context, db),
    ]);
    const activeMembers = members.filter((member) => member.isActive);
    const latestTransactionMonth =
      latestTransactionRow?.latestTransactionDate?.slice(0, 7) ?? null;

    return {
      workspaceName,
      setup: {
        activeMemberCount: activeMembers.length,
      },
      workflow: {
        importCount,
        latestTransactionMonth,
        reviewQueueCount,
      },
    };
  });
}

export async function getWorkspaceHomeReportingSnapshot(
  context: CurrentWorkspaceContext,
  input: { month?: string } = {},
  db: DbExecutor = getDb(),
): Promise<WorkspaceHomeReportingSnapshot> {
  return runWithWorkspaceDatabaseUser(context, async () => {
    const selectedMonth = normalizeMonthInput(input.month);
    const [workspaceName, report] = await Promise.all([
      getWorkspaceName(context),
      getMonthlyReport(context, {
        month: selectedMonth,
        mode: "payment_date",
      }, db),
    ]);
    const hasActivity =
      report.completeness.importedTransactionCount > 0 ||
      report.completeness.manualEntryCount > 0;

    return {
      workspaceName,
      workspaceCurrency: context.baseCurrency,
      selectedMonth,
      reportingMode: "payment_date",
      available: hasActivity,
      completeness: {
        ...report.completeness,
        showAccountOwners: report.sliceMetadata.members.filter((member) => member.isActive).length > 1,
      },
      monthSummary: hasActivity ? report.summary : null,
      spendingScopes: report.spendingScopes,
      topSpendingCategories: report.categoryScopeBreakdown.slice(0, 3),
    };
  });
}

export async function getWorkspaceHomeActivitySnapshot(
  context: CurrentWorkspaceContext,
  input: { month?: string } = {},
  db: DbExecutor = getDb(),
): Promise<WorkspaceHomeActivitySnapshot> {
  const selectedMonth = normalizeMonthInput(input.month);
  return runWithWorkspaceDatabaseUser(context, async () => ({
    latestImports: await listLatestBankImports(context, { month: selectedMonth }, 3, db),
  }));
}

export async function getWorkspaceHomeInvestmentSnapshot(
  context: CurrentWorkspaceContext,
  db: DbExecutor = getDb(),
): Promise<WorkspaceHomeInvestmentSnapshot> {
  return runWithWorkspaceDatabaseUser(context, async () => {
    const accounts = await listInvestmentAccountHoldings(context, db);
    return {
      workspaceCurrency: context.baseCurrency,
      summary: buildInvestmentPortfolioSummary(accounts, null),
      accountCount: accounts.length,
      staleAccountCount: countStaleInvestmentAccounts(accounts, new Date()),
    };
  });
}

export async function getWorkspaceHomeRecurringStatus(
  context: CurrentWorkspaceContext,
  input: { month?: string } = {},
  db: DbExecutor = getDb(),
): Promise<WorkspaceHomeRecurringStatus> {
  const month = normalizeMonthInput(input.month);
  return runWithWorkspaceDatabaseUser(context, async () => {
    const [rules, generatedRows] = await Promise.all([
      listRecurringEntries(context, db),
      listGeneratedManualEntries(context, { startMonth: month, endMonth: month }, db),
    ]);

    return deriveRecurringMonthStatus({
      month,
      currentMonth: currentMonthString(),
      rules,
      generatedRows,
    });
  });
}
