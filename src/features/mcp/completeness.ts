import { and, count, eq, gte, lt, max, sql } from "drizzle-orm";
import { z } from "zod/v4";

import type { DbExecutor } from "@/db";
import {
  financialAccounts,
  importSources,
  imports,
  manualEntries,
  transactions,
  users,
  workspaceMembers,
} from "@/db/schema";
import { deriveRecurringMonthStatus } from "@/features/home/recurring-status";
import type { AccountExpectationStatus } from "@/features/month-close/expectations";
import type { WorkspaceHomeRecurringStatus } from "@/features/home/types";
import { listGeneratedManualEntries, listRecurringEntries } from "@/features/recurring/service";
import { currentMonthString } from "@/features/recurring/utils";
import { getMonthCompleteness, type MonthCompleteness } from "@/features/reporting/monthly-report";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { shiftYearMonth } from "@/lib/dates/months";
import { maskDigitRuns, maskNullableDigitRuns } from "./masking";
import { listMcpAccounts, listMcpMemberNames, resolveMemberName, type McpAccountFreshness } from "./portfolio";
import { compareArgs } from "./reports";

export const completenessArgs = z.object({ month: compareArgs.shape.month }).strict();

export const completenessLimitations = [
  "Card statements are checked against expected accounts. Manual items without a recurring rule cannot be detected; ask the responsible member.",
  "Counts reflect what has been imported or entered so far; a current month is partial.",
];

export type McpCompleteness = {
  month: string;
  isCurrentMonth: boolean;
  report: {
    status: MonthCompleteness["status"];
    importedTransactionCount: number;
    reviewedTransactionCount: number;
    pendingTransactionCount: number;
    unresolvedAttributionCount: number;
    manualEntryCount: number;
    pendingFxCount: number;
  };
  recurring: { status: string; missingRuleCount: number };
  members: McpMember[];
  expectedAccounts: {
    accountId: string;
    displayName: string;
    ownerName: string | null;
    status: AccountExpectationStatus;
    lastTransactionDate: string | null;
  }[];
  accounts: {
    accountId: string;
    displayName: string;
    ownerName: string | null;
    source: string | null;
    transactionCountInMonth: number;
    lastTransactionDateEver: string | null;
  }[];
  importSources: {
    source: string | null;
    type: string;
    lastCompletedImportAt: string | null;
    importsCompletedInMonth: number;
  }[];
  manualEntries: { ownerName: string | null; eventKind: string; origin: "one_time" | "recurring"; count: number }[];
  investments: McpAccountFreshness[];
  limitations: string[];
};

export type McpMember = { memberId: string; name: string | null };

export type McpManualEntryGroup = {
  personalOwnerMemberId: string | null;
  receivedByMemberId: string | null;
  payerMemberId: string | null;
  eventKind: string;
  sourceType: "one_time_manual" | "recurring_generated";
  count: number;
};

export type McpCompletenessInputs = {
  month: string;
  currentMonth: string;
  report: MonthCompleteness;
  recurring: Pick<WorkspaceHomeRecurringStatus, "status" | "missingRuleTitles">;
  accounts: McpCompleteness["accounts"];
  importSources: McpCompleteness["importSources"];
  manualEntryGroups: McpManualEntryGroup[];
  memberNames: Map<string, string | null>;
  activeMembers: McpMember[];
  investments: McpAccountFreshness[];
};

export function resolveCompletenessMonth(month: string | undefined, today: Date) {
  return month ?? currentMonthString(today).slice(0, 7);
}

export function resolveManualEntryOwnerId(entry: Pick<McpManualEntryGroup, "personalOwnerMemberId" | "receivedByMemberId" | "payerMemberId">) {
  return entry.personalOwnerMemberId ?? entry.receivedByMemberId ?? entry.payerMemberId ?? null;
}

function summarizeManualEntries(groups: McpManualEntryGroup[], memberNames: Map<string, string | null>) {
  const summaries = new Map<string, McpCompleteness["manualEntries"][number]>();
  for (const group of groups) {
    const ownerId = resolveManualEntryOwnerId(group);
    const ownerName = ownerId ? maskNullableDigitRuns(memberNames.get(ownerId) ?? null) : null;
    const origin = group.sourceType === "recurring_generated" ? "recurring" : "one_time";
    const key = JSON.stringify([ownerId, group.eventKind, origin]);
    const summary = summaries.get(key) ?? { ownerName, eventKind: group.eventKind, origin, count: 0 };
    summary.count += group.count;
    summaries.set(key, summary);
  }
  return [...summaries.values()].sort((left, right) =>
    (left.ownerName ?? "\uffff").localeCompare(right.ownerName ?? "\uffff")
    || left.eventKind.localeCompare(right.eventKind)
    || left.origin.localeCompare(right.origin));
}

export function buildMcpCompleteness(inputs: McpCompletenessInputs): McpCompleteness {
  const { report } = inputs;
  return {
    month: inputs.month,
    isCurrentMonth: inputs.month === inputs.currentMonth,
    report: {
      status: report.status,
      importedTransactionCount: report.importedTransactionCount,
      reviewedTransactionCount: report.reviewedTransactionCount,
      pendingTransactionCount: report.pendingTransactionCount,
      unresolvedAttributionCount: report.unresolvedAttributionCount ?? 0,
      manualEntryCount: report.manualEntryCount,
      pendingFxCount: (report.pendingFx ?? []).reduce((total, pending) => total + pending.count, 0),
    },
    recurring: {
      status: inputs.recurring.status,
      missingRuleCount: inputs.recurring.missingRuleTitles.length,
    },
    members: inputs.activeMembers
      .map((member) => ({ memberId: member.memberId, name: maskNullableDigitRuns(member.name) }))
      .sort((left, right) => (left.name ?? "\uffff").localeCompare(right.name ?? "\uffff")),
    expectedAccounts: (report.expectedAccounts ?? []).map((line) => ({
      accountId: line.accountId,
      displayName: maskDigitRuns(line.displayName),
      ownerName: maskNullableDigitRuns(line.ownerName),
      status: line.status,
      lastTransactionDate: line.lastTransactionDate,
    })),
    accounts: inputs.accounts.map((account) => ({
      ...account,
      displayName: maskDigitRuns(account.displayName),
      ownerName: maskNullableDigitRuns(account.ownerName),
      source: maskNullableDigitRuns(account.source),
    })),
    importSources: inputs.importSources.map((source) => ({
      ...source,
      source: maskNullableDigitRuns(source.source),
    })),
    manualEntries: summarizeManualEntries(inputs.manualEntryGroups, inputs.memberNames),
    investments: inputs.investments,
    limitations: [...completenessLimitations],
  };
}

function listAccountActivity(context: CurrentWorkspaceContext, db: DbExecutor, monthStart: string, nextMonthStart: string) {
  return db
    .select({
      accountId: financialAccounts.id,
      displayName: financialAccounts.displayName,
      ownerDisplayNameOverride: workspaceMembers.displayNameOverride,
      ownerUserDisplayName: users.displayName,
      source: importSources.name,
      transactionCountInMonth: sql<number>`count(${transactions.id}) filter (where ${transactions.transactionDate} >= ${monthStart} and ${transactions.transactionDate} < ${nextMonthStart})::int`,
      lastTransactionDateEver: max(transactions.transactionDate),
    })
    .from(financialAccounts)
    .leftJoin(transactions, and(
      eq(transactions.accountId, financialAccounts.id),
      eq(transactions.workspaceId, context.workspaceId),
    ))
    .leftJoin(importSources, eq(importSources.id, financialAccounts.importSourceId))
    .leftJoin(workspaceMembers, eq(workspaceMembers.id, financialAccounts.ownerMemberId))
    .leftJoin(users, eq(users.id, workspaceMembers.userId))
    .where(eq(financialAccounts.workspaceId, context.workspaceId))
    .groupBy(financialAccounts.id, workspaceMembers.displayNameOverride, users.displayName, importSources.name)
    .orderBy(financialAccounts.displayName)
    .then((rows) => rows.map((row) => ({
      accountId: row.accountId,
      displayName: row.displayName,
      ownerName: resolveMemberName(row.ownerDisplayNameOverride, row.ownerUserDisplayName),
      source: row.source,
      transactionCountInMonth: Number(row.transactionCountInMonth),
      lastTransactionDateEver: row.lastTransactionDateEver,
    })));
}

function listCompletedImportSources(context: CurrentWorkspaceContext, db: DbExecutor, monthStart: string, nextMonthStart: string) {
  const windowStart = `${monthStart}T00:00:00Z`;
  const windowEnd = `${nextMonthStart}T00:00:00Z`;
  return db
    .select({
      source: importSources.name,
      type: imports.type,
      lastCompletedImportAt: max(imports.completedAt),
      importsCompletedInMonth: sql<number>`count(*) filter (where ${imports.completedAt} >= ${windowStart}::timestamptz and ${imports.completedAt} < ${windowEnd}::timestamptz)::int`,
    })
    .from(imports)
    .leftJoin(importSources, eq(importSources.id, imports.importSourceId))
    .where(and(eq(imports.workspaceId, context.workspaceId), eq(imports.importStatus, "completed")))
    .groupBy(importSources.name, imports.type)
    .orderBy(importSources.name, imports.type)
    .then((rows) => rows.map((row) => ({
      source: row.source,
      type: row.type,
      lastCompletedImportAt: row.lastCompletedImportAt?.toISOString() ?? null,
      importsCompletedInMonth: Number(row.importsCompletedInMonth),
    })));
}

function listActiveMembers(context: CurrentWorkspaceContext, db: DbExecutor): Promise<McpMember[]> {
  return db
    .select({
      memberId: workspaceMembers.id,
      displayNameOverride: workspaceMembers.displayNameOverride,
      userDisplayName: users.displayName,
    })
    .from(workspaceMembers)
    .leftJoin(users, eq(users.id, workspaceMembers.userId))
    .where(and(eq(workspaceMembers.workspaceId, context.workspaceId), eq(workspaceMembers.isActive, true)))
    .then((rows) => rows.map((row) => ({
      memberId: row.memberId,
      name: resolveMemberName(row.displayNameOverride, row.userDisplayName),
    })));
}

function listManualEntryGroups(context: CurrentWorkspaceContext, db: DbExecutor, monthStart: string, nextMonthStart: string) {
  return db
    .select({
      personalOwnerMemberId: manualEntries.personalOwnerMemberId,
      receivedByMemberId: manualEntries.receivedByMemberId,
      payerMemberId: manualEntries.payerMemberId,
      eventKind: manualEntries.eventKind,
      sourceType: manualEntries.sourceType,
      count: count(),
    })
    .from(manualEntries)
    .where(and(
      eq(manualEntries.workspaceId, context.workspaceId),
      gte(manualEntries.eventDate, monthStart),
      lt(manualEntries.eventDate, nextMonthStart),
    ))
    .groupBy(
      manualEntries.personalOwnerMemberId,
      manualEntries.receivedByMemberId,
      manualEntries.payerMemberId,
      manualEntries.eventKind,
      manualEntries.sourceType,
    );
}

export async function getMcpCompleteness(
  context: CurrentWorkspaceContext,
  db: DbExecutor,
  args: { month?: string },
  today: Date,
): Promise<McpCompleteness> {
  const currentMonth = currentMonthString(today).slice(0, 7);
  const month = resolveCompletenessMonth(args.month, today);
  const monthStart = `${month}-01`;
  const nextMonthStart = `${shiftYearMonth(month, 1)}-01`;
  const [report, rules, generatedRows, accounts, importSourceRows, manualEntryGroups, memberNames, activeMembers, investments] =
    await Promise.all([
      getMonthCompleteness(context, { month }, db, today),
      listRecurringEntries(context, db),
      listGeneratedManualEntries(context, { startMonth: monthStart, endMonth: monthStart }, db),
      listAccountActivity(context, db, monthStart, nextMonthStart),
      listCompletedImportSources(context, db, monthStart, nextMonthStart),
      listManualEntryGroups(context, db, monthStart, nextMonthStart),
      listMcpMemberNames(context, db),
      listActiveMembers(context, db),
      listMcpAccounts(context, db, today),
    ]);
  return buildMcpCompleteness({
    month,
    currentMonth,
    report,
    recurring: deriveRecurringMonthStatus({
      month: monthStart,
      currentMonth: `${currentMonth}-01`,
      rules,
      generatedRows,
    }),
    accounts,
    importSources: importSourceRows,
    manualEntryGroups,
    memberNames,
    activeMembers,
    investments: investments.accounts,
  });
}
