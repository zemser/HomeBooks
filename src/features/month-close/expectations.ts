import { and, eq, gte, lt, max, min, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db";
import {
  financialAccounts,
  importSources,
  monthCloseSkips,
  transactions,
  users,
  workspaceMembers,
} from "@/db/schema";
import { currentMonthString } from "@/features/recurring/utils";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { addMonths, monthKey } from "@/lib/dates/months";

export type AccountExpectationStatus = "received" | "skipped" | "due" | "upcoming" | "waiting";

export type ExpectationAccount = {
  accountId: string;
  displayName: string;
  ownerMemberId: string | null;
  ownerName: string | null;
  sourceName: string | null;
  firstTransactionDate: string | null;
  lastTransactionDate: string | null;
  expectedUntilMonth: string | null;
};

export type AccountExpectationLine = Omit<ExpectationAccount, "firstTransactionDate"> & {
  status: AccountExpectationStatus;
  transactionCount: number;
};

export type NotExpectedAccount = Pick<ExpectationAccount, "accountId" | "displayName" | "ownerName"> & {
  expectedUntilMonth: string;
};

export type AccountExpectations = {
  linesByMonth: Map<string, AccountExpectationLine[]>;
  notExpectedByMonth: Map<string, NotExpectedAccount[]>;
};

export type AccountMonthTransactionCount = {
  accountId: string;
  month: string;
  transactionCount: number;
};

export type AccountMonthSkip = {
  accountId: string;
  month: string;
};

function toMonthStart(date: string) {
  return `${date.slice(0, 7)}-01`;
}

function accountMonthKey(accountId: string, month: string) {
  return `${accountId}|${month}`;
}

function isExpectedInMonth(account: ExpectationAccount, month: string) {
  if (!account.firstTransactionDate || toMonthStart(account.firstTransactionDate) > month) {
    return false;
  }
  return account.expectedUntilMonth === null || month <= account.expectedUntilMonth;
}

function sortAccountsByName(accounts: ExpectationAccount[]) {
  return [...accounts].sort(
    (left, right) =>
      left.displayName.localeCompare(right.displayName) || left.accountId.localeCompare(right.accountId),
  );
}

export function buildNotExpectedAccounts(input: {
  months: string[];
  accounts: ExpectationAccount[];
}): Map<string, NotExpectedAccount[]> {
  const accounts = sortAccountsByName(input.accounts);
  return new Map(
    input.months.map((month) => [
      month,
      accounts.flatMap<NotExpectedAccount>((account) =>
        account.firstTransactionDate
          && toMonthStart(account.firstTransactionDate) <= month
          && account.expectedUntilMonth !== null
          && account.expectedUntilMonth < month
          ? [{
            accountId: account.accountId,
            displayName: account.displayName,
            ownerName: account.ownerName,
            expectedUntilMonth: account.expectedUntilMonth,
          }]
          : [],
      ),
    ]),
  );
}

export function buildAccountExpectationLines(input: {
  months: string[];
  currentMonth: string;
  accounts: ExpectationAccount[];
  transactionCountsByAccountMonth: AccountMonthTransactionCount[];
  accountSkips: AccountMonthSkip[];
}): Map<string, AccountExpectationLine[]> {
  const transactionCounts = new Map(
    input.transactionCountsByAccountMonth.map((row) => [
      accountMonthKey(row.accountId, row.month),
      row.transactionCount,
    ]),
  );
  const skippedAccountMonths = new Set(
    input.accountSkips.map((skip) => accountMonthKey(skip.accountId, skip.month)),
  );
  const accounts = sortAccountsByName(input.accounts);

  return new Map(
    input.months.map((month) => {
      const lines = accounts
        .filter((account) => isExpectedInMonth(account, month))
        .map<AccountExpectationLine>((account) => {
          const key = accountMonthKey(account.accountId, month);
          const transactionCount = transactionCounts.get(key) ?? 0;
          const status: AccountExpectationStatus = transactionCount > 0
            ? "received"
            : skippedAccountMonths.has(key)
              ? "skipped"
              : month > input.currentMonth
                ? "upcoming"
                : month === input.currentMonth
                  ? "due"
                  : "waiting";
          return {
            accountId: account.accountId,
            displayName: account.displayName,
            ownerMemberId: account.ownerMemberId,
            ownerName: account.ownerName,
            sourceName: account.sourceName,
            status,
            transactionCount,
            lastTransactionDate: account.lastTransactionDate,
            expectedUntilMonth: account.expectedUntilMonth,
          };
        });
      return [month, lines];
    }),
  );
}

export function countWaitingLines(lines: readonly Pick<AccountExpectationLine, "status">[] | undefined) {
  return (lines ?? []).filter((line) => line.status === "waiting").length;
}

export function countDueLines(lines: readonly Pick<AccountExpectationLine, "status">[] | undefined) {
  return (lines ?? []).filter((line) => line.status === "due").length;
}

export async function getAccountExpectations(
  context: CurrentWorkspaceContext,
  months: string[],
  db: DbExecutor,
  now: Date = new Date(),
): Promise<AccountExpectations> {
  if (months.length === 0) {
    return { linesByMonth: new Map(), notExpectedByMonth: new Map() };
  }

  const sortedMonths = [...months].sort();
  const firstMonth = sortedMonths[0];
  const nextMonthStart = monthKey(addMonths(new Date(`${sortedMonths.at(-1)}T00:00:00.000Z`), 1));
  const transactionMonth = sql<string>`date_trunc('month', ${transactions.transactionDate})::date::text`;

  const [accounts, transactionCounts, accountSkips] = await Promise.all([
    db
      .select({
        accountId: financialAccounts.id,
        displayName: financialAccounts.displayName,
        ownerMemberId: financialAccounts.ownerMemberId,
        ownerDisplayNameOverride: workspaceMembers.displayNameOverride,
        ownerUserDisplayName: users.displayName,
        sourceName: importSources.name,
        expectedUntilMonth: financialAccounts.expectedUntilMonth,
        firstTransactionDate: min(transactions.transactionDate),
        lastTransactionDate: max(transactions.transactionDate),
      })
      .from(financialAccounts)
      .innerJoin(transactions, and(
        eq(transactions.accountId, financialAccounts.id),
        eq(transactions.workspaceId, context.workspaceId),
      ))
      .leftJoin(importSources, eq(importSources.id, financialAccounts.importSourceId))
      .leftJoin(workspaceMembers, eq(workspaceMembers.id, financialAccounts.ownerMemberId))
      .leftJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(financialAccounts.workspaceId, context.workspaceId))
      .groupBy(financialAccounts.id, workspaceMembers.displayNameOverride, users.displayName, importSources.name)
      .having(lt(min(transactions.transactionDate), nextMonthStart)),
    db
      .select({
        accountId: transactions.accountId,
        month: transactionMonth,
        transactionCount: sql<number>`count(*)::int`,
      })
      .from(transactions)
      .where(and(
        eq(transactions.workspaceId, context.workspaceId),
        gte(transactions.transactionDate, firstMonth),
        lt(transactions.transactionDate, nextMonthStart),
      ))
      .groupBy(transactions.accountId, transactionMonth),
    db
      .select({
        accountId: monthCloseSkips.subjectId,
        month: monthCloseSkips.month,
      })
      .from(monthCloseSkips)
      .where(and(
        eq(monthCloseSkips.workspaceId, context.workspaceId),
        eq(monthCloseSkips.subjectType, "account"),
        gte(monthCloseSkips.month, firstMonth),
        lt(monthCloseSkips.month, nextMonthStart),
      )),
  ]);

  const expectationAccounts = accounts.map(({ ownerDisplayNameOverride, ownerUserDisplayName, ...account }) => ({
    ...account,
    ownerName: ownerDisplayNameOverride?.trim() || ownerUserDisplayName?.trim() || null,
  }));

  return {
    linesByMonth: buildAccountExpectationLines({
      months,
      currentMonth: currentMonthString(now),
      accounts: expectationAccounts,
      transactionCountsByAccountMonth: transactionCounts.map((row) => ({
        ...row,
        transactionCount: Number(row.transactionCount),
      })),
      accountSkips,
    }),
    notExpectedByMonth: buildNotExpectedAccounts({ months, accounts: expectationAccounts }),
  };
}
