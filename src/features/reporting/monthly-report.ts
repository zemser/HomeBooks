import { eq } from "drizzle-orm";
import { getDb, type DbExecutor } from "@/db";
import { workspaceCategories } from "@/db/schema";
import { type ReportingWindow, buildRollingTwelveWindow, buildYearToDateWindow } from "@/features/reporting/periods";
import { type CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { listMonthsBetween, monthKey } from "@/lib/dates/months";
import { combinePendingFx, pendingFxByMonth } from "./pending-fx";
import { subtractMoney, type ReportingViewMode } from "./report-values";
import { type MonthlyReportData, type YearReportData, type YearReportSource, type YearToDateReportData, type RollingTwelveReportData, type DashboardSnapshot } from "./report-types";
import { normalizeMonthInput, normalizeReportingModeInput, buildMonthWindow, getMonthCompleteness, getMonthCompletenessForMonths } from "./month-completeness";
import { formatLineItemMemberName, sumMoney, buildSpendingScopeSummaries, buildCategoryScopeBreakdown, buildMemberIncomeSummaries, buildYearReportData, accumulateCategoryBreakdown, accumulateMemberBreakdown, buildMonthBuckets, summarizeBuckets } from "./report-aggregation";
import { getReportMembers, listReportRecordsForRange } from "./report-records";

export { REPORTING_VIEW_MODES, type ReportingViewMode } from "./report-values";
export * from "./report-types";
export * from "./month-completeness";
export {
  buildCategoryScopeBreakdown,
  buildMemberIncomeSummaries,
  buildSpendingScopeSummaries,
  buildYearReportData,
} from "./report-aggregation";

export async function getMonthlyReport(
  context: CurrentWorkspaceContext,
  input?: { month?: string; mode?: ReportingViewMode | string },
  db: DbExecutor = getDb(),
): Promise<MonthlyReportData> {
  const selectedMonth = normalizeMonthInput(input?.month);
  const reportingMode = normalizeReportingModeInput(input?.mode);

  const [members, allRecords, completeness, categories] = await Promise.all([
    getReportMembers(context, db),
    listReportRecordsForRange(context, selectedMonth, selectedMonth, reportingMode, db),
    getMonthCompleteness(context, { month: selectedMonth }, db),
    db.select({ id: workspaceCategories.id, name: workspaceCategories.name })
      .from(workspaceCategories)
      .where(eq(workspaceCategories.workspaceId, context.workspaceId)),
  ]);
  const memberNames = new Map(members.map((member) => [member.id, member.displayName]));
  const spendingScopes = buildSpendingScopeSummaries(allRecords, members);

  const incomeTotal = sumMoney(
    allRecords
      .filter((record) => record.direction === "income")
      .map((record) => record.normalizedAmount),
  );
  const expenseTotal = sumMoney(spendingScopes.map((scope) => scope.expenseTotal));
  const importedRecords = allRecords.filter(
    (record) => record.sourceKind === "imported_transaction",
  );
  const manualRecords = allRecords.filter(
    (record) => record.sourceKind !== "imported_transaction",
  );

  return {
    summary: {
      selectedMonth,
      reportingMode,
      workspaceCurrency: context.baseCurrency,
      incomeTotal,
      expenseTotal,
      savingsTotal: subtractMoney(incomeTotal, expenseTotal),
      importedTransactionCount: importedRecords.length,
      manualEntryCount: manualRecords.length,
    },
    completeness,
    sliceMetadata: { members, categories },
    spendingScopes,
    categoryScopeBreakdown: buildCategoryScopeBreakdown(allRecords, spendingScopes),
    memberIncome: buildMemberIncomeSummaries(allRecords, members),
    categoryBreakdown: accumulateCategoryBreakdown(allRecords),
    memberBreakdown: accumulateMemberBreakdown(allRecords, memberNames),
    lineItems: allRecords.map((record) => ({
      id: record.id,
      sourceKind: record.sourceKind,
      sourceRecordId: record.sourceRecordId,
      sourceEventDate: record.sourceEventDate,
      sourceNormalizedAmount: record.sourceNormalizedAmount,
      title: record.title,
      eventDate: record.eventDate,
      direction: record.direction,
      normalizedAmount: record.normalizedAmount,
      workspaceCurrency: context.baseCurrency,
      classificationType: record.classificationType,
      category: record.category,
      categoryId: record.categoryId,
      memberId: record.memberId,
      memberName: formatLineItemMemberName(record, memberNames),
      personalOwnerName: record.personalOwnerMemberId
        ? memberNames.get(record.personalOwnerMemberId) ?? "Unknown member"
        : null,
      paidByName: record.paidByMemberId
        ? memberNames.get(record.paidByMemberId) ?? "Unknown member"
        : null,
      receivedByName: record.receivedByMemberId
        ? memberNames.get(record.receivedByMemberId) ?? "Unknown member"
        : null,
      fxDetails: record.fxDetails,
    })),
  };
}

export async function loadYearReportSource(
  context: CurrentWorkspaceContext,
  input?: { throughMonth?: string; mode?: ReportingViewMode | string },
  db: DbExecutor = getDb(),
): Promise<YearReportSource> {
  const selectedMonth = normalizeMonthInput(input?.throughMonth);
  const currentMonth = normalizeMonthInput();
  const reportingMode = normalizeReportingModeInput(input?.mode);
  const year = Number(selectedMonth.slice(0, 4));
  const currentYear = Number(currentMonth.slice(0, 4));
  const startMonth = `${year}-01-01`;
  const endMonth =
    year < currentYear
      ? `${year}-12-01`
      : year === currentYear
        ? selectedMonth < currentMonth
          ? selectedMonth
          : currentMonth
        : selectedMonth;
  const includedMonths = listMonthsBetween(
    new Date(`${startMonth}T00:00:00.000Z`),
    new Date(`${endMonth}T00:00:00.000Z`),
  ).map(monthKey);
  const [members, records, completeness] = await Promise.all([
    getReportMembers(context, db),
    listReportRecordsForRange(context, startMonth, endMonth, reportingMode, db),
    getMonthCompletenessForMonths(context, includedMonths, db),
  ]);

  return {
    year,
    workspaceCurrency: context.baseCurrency,
    includedMonths,
    records,
    members,
    completeness,
    reportingMode,
    throughMonth: endMonth,
  };
}

export async function getYearReport(
  context: CurrentWorkspaceContext,
  input?: { throughMonth?: string; mode?: ReportingViewMode | string },
  db: DbExecutor = getDb(),
): Promise<YearReportData> {
  return buildYearReportData(await loadYearReportSource(context, input, db));
}

async function getPeriodReport(
  context: CurrentWorkspaceContext,
  input: { throughMonth?: string; mode?: ReportingViewMode | string } | undefined,
  db: DbExecutor,
  makeWindow: (referenceMonth: Date) => ReportingWindow,
) {
  const selectedMonth = normalizeMonthInput(input?.throughMonth);
  const reportingMode = normalizeReportingModeInput(input?.mode);
  const window = makeWindow(new Date(`${selectedMonth}T00:00:00.000Z`));
  const [records, pending] = await Promise.all([
    listReportRecordsForRange(context, window.periodStart, window.periodEnd, reportingMode, db),
    pendingFxByMonth(db, context.workspaceId, window.periodStart, buildMonthWindow(window.periodEnd).nextMonthStart),
  ]);
  const months = buildMonthBuckets(records, window.includedMonths).map(month => ({
    ...month, pendingFx: pending.get(month.month) ?? [],
  }));
  return {
    summary: {...summarizeBuckets(selectedMonth, reportingMode, context.baseCurrency, months),
      pendingFx: combinePendingFx(pending.values())},
    months,
  };
}

export async function getYearToDateReport(
  context: CurrentWorkspaceContext,
  input?: { throughMonth?: string; mode?: ReportingViewMode | string },
  db: DbExecutor = getDb(),
): Promise<YearToDateReportData> {
  return getPeriodReport(context, input, db, buildYearToDateWindow);
}

export async function getRollingTwelveReport(
  context: CurrentWorkspaceContext,
  input?: { throughMonth?: string; mode?: ReportingViewMode | string },
  db: DbExecutor = getDb(),
): Promise<RollingTwelveReportData> {
  return getPeriodReport(context, input, db, buildRollingTwelveWindow);
}

export async function getDashboardSnapshot(
  context: CurrentWorkspaceContext,
  input?: { month?: string; mode?: ReportingViewMode | string },
  db: DbExecutor = getDb(),
): Promise<DashboardSnapshot> {
  const selectedMonth = normalizeMonthInput(input?.month);
  const reportingMode = normalizeReportingModeInput(input?.mode, "allocated_period");
  const [monthReport, rollingTwelveReport] = await Promise.all([
    getMonthlyReport(context, { month: selectedMonth, mode: reportingMode }, db),
    getRollingTwelveReport(context, {
      throughMonth: selectedMonth,
      mode: reportingMode,
    }, db),
  ]);

  return {
    selectedMonth,
    reportingMode,
    workspaceCurrency: context.baseCurrency,
    monthSummary: monthReport.summary,
    rollingTwelveSummary: rollingTwelveReport.summary,
    trailingMonths: rollingTwelveReport.months,
  };
}

export function listReportMonthsInRange(startMonth: string, endMonth: string) {
  return listMonthsBetween(
    new Date(`${startMonth}T00:00:00.000Z`),
    new Date(`${endMonth}T00:00:00.000Z`),
  ).map(monthKey);
}
