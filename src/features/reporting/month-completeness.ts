import { and, eq, gte, lt, sql } from "drizzle-orm";
import { getDb, type DbExecutor } from "@/db";
import { manualEntries, transactionClassifications, transactions } from "@/db/schema";
import {
  countDueLines,
  countWaitingLines,
  getAccountExpectations,
  type AccountExpectations,
} from "@/features/month-close/expectations";
import { getRecurringMonthStatuses } from "@/features/month-close/recurring-months";
import { countWaitingRuleLines } from "@/features/home/recurring-status";
import { currentMonthString } from "@/features/recurring/utils";
import { type CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { addMonths, monthKey } from "@/lib/dates/months";
import { pendingFxByMonth } from "./pending-fx";
import { DEFAULT_REPORTING_VIEW_MODE, type ReportingViewMode } from "./report-values";
import { type MonthCompletenessStatus, type MonthCompleteness, type MonthCompletenessCounts } from "./report-types";

export function normalizeMonthInput(value?: string) {
  if (!value) {
    return currentMonthString();
  }

  const normalized = value.trim().length === 7 ? `${value.trim()}-01` : value.trim();
  const parsed = new Date(`${normalized}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Month must use YYYY-MM or YYYY-MM-01.");
  }

  return monthKey(parsed);
}

export function normalizeReportingModeInput(
  value?: string,
  fallback: ReportingViewMode = DEFAULT_REPORTING_VIEW_MODE,
): ReportingViewMode {
  return value === "payment_date" || value === "allocated_period" ? value : fallback;
}

export function buildMonthWindow(selectedMonth: string) {
  const monthStart = new Date(`${selectedMonth}T00:00:00.000Z`);
  const nextMonthStart = addMonths(monthStart, 1);

  return {
    monthStart: selectedMonth,
    nextMonthStart: monthKey(nextMonthStart),
  };
}

export function buildMonthCompleteness(
  month: string,
  counts: MonthCompletenessCounts,
): MonthCompleteness {
  const pendingTransactionCount = Math.max(
    0,
    counts.importedTransactionCount - counts.reviewedTransactionCount,
  );
  const status: MonthCompletenessStatus =
    counts.importedTransactionCount === 0 && counts.manualEntryCount === 0
      ? "empty"
      : pendingTransactionCount > 0
          || Boolean(counts.pendingFx?.length)
          || (counts.unresolvedAttributionCount ?? 0) > 0
          || (counts.waitingAccountCount ?? 0) > 0
          || (counts.dueAccountCount ?? 0) > 0
          || (counts.waitingRecurringCount ?? 0) > 0
        ? "in_progress"
        : "complete";

  return {
    month,
    status,
    ...counts,
    pendingTransactionCount,
  };
}

function expectationCounts({ linesByMonth, notExpectedByMonth }: AccountExpectations, month: string) {
  const expectedAccounts = linesByMonth.get(month) ?? [];
  return {
    waitingAccountCount: countWaitingLines(expectedAccounts),
    dueAccountCount: countDueLines(expectedAccounts),
    expectedAccounts,
    notExpectedAccounts: notExpectedByMonth.get(month) ?? [],
  };
}

export async function getMonthCompleteness(
  context: CurrentWorkspaceContext,
  input?: { month?: string },
  db: DbExecutor = getDb(),
  now: Date = new Date(),
): Promise<MonthCompleteness> {
  const selectedMonth = normalizeMonthInput(input?.month);
  const { monthStart, nextMonthStart } = buildMonthWindow(selectedMonth);
  const [pendingFx, transactionCounts, manualEntryCount, expectations, recurringStatuses] = await Promise.all([
    pendingFxByMonth(db, context.workspaceId, monthStart, nextMonthStart),
    db
      .select({
        importedTransactionCount: sql<number>`count(${transactions.id})::int`,
        reviewedTransactionCount: sql<number>`count(${transactionClassifications.id})::int`,
        pendingOutflowTotal: sql<string>`coalesce(sum(abs(${transactions.normalizedAmount})) filter (where ${transactionClassifications.id} is null and ${transactions.direction} = 'debit' and (${transactions.valuationState} <> 'pending' and coalesce(${transactions.normalizationRateSource}, '') not like '%missing-monthly-rate%')), 0)::text`,
        unresolvedAttributionCount: sql<number>`count(*) filter (where (${transactionClassifications.classificationType} in ('personal', 'shared') and ${transactionClassifications.paidByMemberId} is null) or (${transactionClassifications.classificationType} = 'income' and ${transactionClassifications.receivedByMemberId} is null))::int`,
        reportableTransactionCount: sql<number>`count(*) filter (where ${transactionClassifications.classificationType} in ('personal', 'shared', 'income') and (${transactions.valuationState} <> 'pending' and coalesce(${transactions.normalizationRateSource}, '') not like '%missing-monthly-rate%'))::int`,
        excludedTransactionCount: sql<number>`count(*) filter (where ${transactionClassifications.classificationType} in ('transfer', 'ignore') or (${transactionClassifications.classificationType} in ('personal', 'shared', 'income') and (${transactions.valuationState} = 'pending' or coalesce(${transactions.normalizationRateSource}, '') like '%missing-monthly-rate%')))::int`,
        placeholderFxTransactionCount: sql<number>`count(*) filter (where (${transactions.valuationState} = 'pending' or coalesce(${transactions.normalizationRateSource}, '') like '%missing-monthly-rate%') or coalesce(${transactions.normalizationRateSource}, '') like '%placeholder%')::int`,
      })
      .from(transactions)
      .leftJoin(
        transactionClassifications,
        eq(transactionClassifications.transactionId, transactions.id),
      )
      .where(
        and(
          eq(transactions.workspaceId, context.workspaceId),
          gte(transactions.transactionDate, monthStart),
          lt(transactions.transactionDate, nextMonthStart),
        ),
      )
      .then((rows) => rows[0]),
    db.$count(
      manualEntries,
      and(
        eq(manualEntries.workspaceId, context.workspaceId),
        gte(manualEntries.eventDate, monthStart),
        lt(manualEntries.eventDate, nextMonthStart),
      ),
    ),
    getAccountExpectations(context, [selectedMonth], db, now),
    getRecurringMonthStatuses(context, [selectedMonth], db, { now }),
  ]);

  return buildMonthCompleteness(selectedMonth, {
    ...expectationCounts(expectations, selectedMonth),
    waitingRecurringCount: countWaitingRuleLines(recurringStatuses.get(selectedMonth)?.ruleLines),
    pendingFx: pendingFx.get(selectedMonth) ?? [],
    pendingOutflowTotal: Number(transactionCounts?.pendingOutflowTotal ?? 0),
    unresolvedAttributionCount: Number(transactionCounts?.unresolvedAttributionCount ?? 0),
    placeholderFxTransactionCount: Number(transactionCounts?.placeholderFxTransactionCount ?? 0),
    importedTransactionCount: Number(transactionCounts?.importedTransactionCount ?? 0),
    reviewedTransactionCount: Number(transactionCounts?.reviewedTransactionCount ?? 0),
    reportableTransactionCount: Number(transactionCounts?.reportableTransactionCount ?? 0),
    excludedTransactionCount: Number(transactionCounts?.excludedTransactionCount ?? 0),
    manualEntryCount: Number(manualEntryCount),
  });
}

export async function getLatestFinancialActivityMonth(
  context: CurrentWorkspaceContext,
  db: DbExecutor = getDb(),
) {
  const [latestTransaction, latestManualEntry] = await Promise.all([
    db
      .select({ latestDate: sql<string | null>`max(${transactions.transactionDate})::text` })
      .from(transactions)
      .where(eq(transactions.workspaceId, context.workspaceId))
      .then((rows) => rows[0]?.latestDate ?? null),
    db
      .select({ latestDate: sql<string | null>`max(${manualEntries.eventDate})::text` })
      .from(manualEntries)
      .where(eq(manualEntries.workspaceId, context.workspaceId))
      .then((rows) => rows[0]?.latestDate ?? null),
  ]);
  const latestDate = [latestTransaction, latestManualEntry]
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);

  return latestDate ? normalizeMonthInput(latestDate) : normalizeMonthInput();
}

export async function getMonthCompletenessForMonths(
  context: CurrentWorkspaceContext,
  months: string[],
  db: DbExecutor,
) {
  if (months.length === 0) {
    return [];
  }

  const firstMonth = months[0];
  const { nextMonthStart } = buildMonthWindow(months[months.length - 1]);
  const transactionMonth = sql<string>`date_trunc('month', ${transactions.transactionDate})::date::text`;
  const manualEntryMonth = sql<string>`date_trunc('month', ${manualEntries.eventDate})::date::text`;
  const [pendingFx, transactionRows, manualEntryRows, expectations, recurringStatuses] = await Promise.all([
    pendingFxByMonth(db, context.workspaceId, firstMonth, nextMonthStart),
    db
      .select({
        month: transactionMonth,
        importedTransactionCount: sql<number>`count(${transactions.id})::int`,
        reviewedTransactionCount: sql<number>`count(${transactionClassifications.id})::int`,
        pendingOutflowTotal: sql<string>`coalesce(sum(abs(${transactions.normalizedAmount})) filter (where ${transactionClassifications.id} is null and ${transactions.direction} = 'debit' and (${transactions.valuationState} <> 'pending' and coalesce(${transactions.normalizationRateSource}, '') not like '%missing-monthly-rate%')), 0)::text`,
        unresolvedAttributionCount: sql<number>`count(*) filter (where (${transactionClassifications.classificationType} in ('personal', 'shared') and ${transactionClassifications.paidByMemberId} is null) or (${transactionClassifications.classificationType} = 'income' and ${transactionClassifications.receivedByMemberId} is null))::int`,
        reportableTransactionCount: sql<number>`count(*) filter (where ${transactionClassifications.classificationType} in ('personal', 'shared', 'income') and (${transactions.valuationState} <> 'pending' and coalesce(${transactions.normalizationRateSource}, '') not like '%missing-monthly-rate%'))::int`,
        excludedTransactionCount: sql<number>`count(*) filter (where ${transactionClassifications.classificationType} in ('transfer', 'ignore') or (${transactionClassifications.classificationType} in ('personal', 'shared', 'income') and (${transactions.valuationState} = 'pending' or coalesce(${transactions.normalizationRateSource}, '') like '%missing-monthly-rate%')))::int`,
        placeholderFxTransactionCount: sql<number>`count(*) filter (where (${transactions.valuationState} = 'pending' or coalesce(${transactions.normalizationRateSource}, '') like '%missing-monthly-rate%') or coalesce(${transactions.normalizationRateSource}, '') like '%placeholder%')::int`,
      })
      .from(transactions)
      .leftJoin(
        transactionClassifications,
        eq(transactionClassifications.transactionId, transactions.id),
      )
      .where(
        and(
          eq(transactions.workspaceId, context.workspaceId),
          gte(transactions.transactionDate, firstMonth),
          lt(transactions.transactionDate, nextMonthStart),
        ),
      )
      .groupBy(transactionMonth),
    db
      .select({
        month: manualEntryMonth,
        manualEntryCount: sql<number>`count(${manualEntries.id})::int`,
      })
      .from(manualEntries)
      .where(
        and(
          eq(manualEntries.workspaceId, context.workspaceId),
          gte(manualEntries.eventDate, firstMonth),
          lt(manualEntries.eventDate, nextMonthStart),
        ),
      )
      .groupBy(manualEntryMonth),
    getAccountExpectations(context, months, db),
    getRecurringMonthStatuses(context, months, db),
  ]);
  const transactionCountsByMonth = new Map(transactionRows.map((row) => [row.month, row]));
  const manualCountsByMonth = new Map(
    manualEntryRows.map((row) => [row.month, Number(row.manualEntryCount)]),
  );

  return months.map((month) => {
    const counts = transactionCountsByMonth.get(month);

    return buildMonthCompleteness(month, {
      ...expectationCounts(expectations, month),
      waitingRecurringCount: countWaitingRuleLines(recurringStatuses.get(month)?.ruleLines),
      pendingFx: pendingFx.get(month) ?? [],
      pendingOutflowTotal: Number(counts?.pendingOutflowTotal ?? 0),
      unresolvedAttributionCount: Number(counts?.unresolvedAttributionCount ?? 0),
      placeholderFxTransactionCount: Number(counts?.placeholderFxTransactionCount ?? 0),
      importedTransactionCount: Number(counts?.importedTransactionCount ?? 0),
      reviewedTransactionCount: Number(counts?.reviewedTransactionCount ?? 0),
      reportableTransactionCount: Number(counts?.reportableTransactionCount ?? 0),
      excludedTransactionCount: Number(counts?.excludedTransactionCount ?? 0),
      manualEntryCount: manualCountsByMonth.get(month) ?? 0,
    });
  });
}
