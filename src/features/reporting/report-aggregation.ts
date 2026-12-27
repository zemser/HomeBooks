import Big from "big.js";
import { type ClassificationType } from "@/features/expenses/constants";
import { reportScopeMemberId, type MemberAttribution } from "@/features/expenses/payer";
import { type MonthKey } from "@/lib/dates/months";
import { combinePendingFx } from "./pending-fx";
import { getCategoryLabel, reportCategoryKey, subtractMoney, type ReportingViewMode } from "./report-values";
import { type ReportDirection, type MonthCompleteness, type MonthlyCategoryBreakdownItem, type MonthlyMemberBreakdownItem, type SpendingScope, type SpendingScopeSummary, type CategoryScopeAmount, type MonthlyCategoryScopeBreakdownItem, type MemberIncomeSummary, type ReportMember, type MonthlyReportLineItem, type YearMonthSummary, type YearReportData, type ReportingMonthBucket, type ReportRecord, type ScopeAggregationRecord, type YearAggregationRecord } from "./report-types";

export function attributionMemberId(
  classificationType: ClassificationType,
  attribution: MemberAttribution,
) {
  return reportScopeMemberId(classificationType, attribution);
}

export function formatLineItemMemberName(
  record: ReportRecord,
  memberNames: Map<string, string>,
) {
  const personalOwnerName = record.personalOwnerMemberId
    ? memberNames.get(record.personalOwnerMemberId) ?? "Unknown member"
    : null;
  const paidByName = record.paidByMemberId
    ? memberNames.get(record.paidByMemberId) ?? "Unknown member"
    : null;
  const receivedByName = record.receivedByMemberId
    ? memberNames.get(record.receivedByMemberId) ?? "Unknown member"
    : null;

  if (record.classificationType === "personal") {
    if (personalOwnerName && paidByName && personalOwnerName !== paidByName) {
      return `${personalOwnerName} · paid by ${paidByName}`;
    }
    return personalOwnerName;
  }

  if (record.classificationType === "income") {
    return receivedByName;
  }

  return paidByName;
}

export function toNumber(amount: string | number | null | undefined) {
  const parsed = Number(amount);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function normalizeImportedDirection(classificationType: ClassificationType): ReportDirection {
  return classificationType === "income" ? "income" : "expense";
}

function addMoney(left: number, right: number) {
  return Number(new Big(left).plus(right).toString());
}

export function sumMoney(values: number[]) {
  return Number(values.reduce((total, value) => total.plus(value), new Big(0)).toString());
}

function divideMoney(amount: number, divisor: number) {
  return divisor > 0 ? Number(new Big(amount).div(divisor).toString()) : 0;
}

function isSpendingScope(value: ClassificationType): value is SpendingScope {
  return value === "personal" || value === "shared";
}

function spendingScopeKey(scope: SpendingScope, memberId: string | null) {
  return scope === "personal" ? `personal:${memberId ?? "unassigned"}` : scope;
}

function spendingScopeLabel(
  scope: SpendingScope,
  memberId: string | null,
  memberNames: Map<string, string>,
) {
  if (scope === "personal") {
    return `Personal · ${memberId ? memberNames.get(memberId) ?? "Unknown member" : "Unassigned"}`;
  }

  return "Shared";
}

export function buildSpendingScopeSummaries(
  records: ScopeAggregationRecord[],
  members: ReportMember[],
): SpendingScopeSummary[] {
  const memberNames = new Map(members.map((member) => [member.id, member.displayName]));
  const memberOrder = new Map(members.map((member, index) => [member.id, index]));
  const summaries = new Map<string, SpendingScopeSummary>();

  const ensureSummary = (scope: SpendingScope, memberId: string | null) => {
    const key = spendingScopeKey(scope, memberId);
    const existing = summaries.get(key);

    if (existing) {
      return existing;
    }

    const summary: SpendingScopeSummary = {
      key,
      scope,
      memberId,
      label: spendingScopeLabel(scope, memberId, memberNames),
      expenseTotal: 0,
      itemCount: 0,
    };
    summaries.set(key, summary);
    return summary;
  };

  for (const member of members) {
    if (member.isActive) {
      ensureSummary("personal", member.id);
    }
  }

  ensureSummary("shared", null);

  for (const record of records) {
    if (record.direction !== "expense" || !isSpendingScope(record.classificationType)) {
      continue;
    }

    const memberId = record.classificationType === "personal" ? record.memberId : null;
    const summary = ensureSummary(record.classificationType, memberId);
    summary.expenseTotal = addMoney(summary.expenseTotal, record.normalizedAmount);
    summary.itemCount += 1;
  }

  return Array.from(summaries.values()).sort((left, right) => {
    if (left.scope !== right.scope) {
      const order: SpendingScope[] = ["personal", "shared"];
      return order.indexOf(left.scope) - order.indexOf(right.scope);
    }

    if (left.scope !== "personal") {
      return 0;
    }

    return (
      (left.memberId ? memberOrder.get(left.memberId) : undefined) ?? Number.MAX_SAFE_INTEGER
    ) - (
      (right.memberId ? memberOrder.get(right.memberId) : undefined) ?? Number.MAX_SAFE_INTEGER
    );
  });
}

export function buildCategoryScopeBreakdown(
  records: ScopeAggregationRecord[],
  spendingScopes: SpendingScopeSummary[],
): MonthlyCategoryScopeBreakdownItem[] {
  const breakdown = new Map<
    string,
    MonthlyCategoryScopeBreakdownItem & { amountsByKey: Map<string, CategoryScopeAmount> }
  >();

  for (const record of records) {
    if (record.direction !== "expense" || !isSpendingScope(record.classificationType)) {
      continue;
    }

    const category = getCategoryLabel(record.category);
    const categoryKey = reportCategoryKey(record.categoryId, category);
    const current = breakdown.get(categoryKey) ?? {
      categoryId: record.categoryId,
      category,
      amounts: [],
      amountsByKey: new Map(
        spendingScopes.map((scope) => [
          scope.key,
          {
            scope: scope.scope,
            memberId: scope.memberId,
            amount: 0,
            itemCount: 0,
          },
        ]),
      ),
      expenseTotal: 0,
      itemCount: 0,
    };
    const scopeKey = spendingScopeKey(
      record.classificationType,
      record.classificationType === "personal" ? record.memberId : null,
    );
    const amount = current.amountsByKey.get(scopeKey);

    if (!amount) {
      throw new Error(`Missing spending scope ${scopeKey} for category aggregation.`);
    }

    amount.amount = addMoney(amount.amount, record.normalizedAmount);
    amount.itemCount += 1;
    current.expenseTotal = addMoney(current.expenseTotal, record.normalizedAmount);
    current.itemCount += 1;
    breakdown.set(categoryKey, current);
  }

  return Array.from(breakdown.values())
    .map(({ amountsByKey, ...item }) => ({
      ...item,
      amounts: spendingScopes.map((scope) => amountsByKey.get(scope.key)!),
    }))
    .sort((left, right) => {
      const totalDifference = right.expenseTotal - left.expenseTotal;
      return totalDifference !== 0 ? totalDifference : left.category.localeCompare(right.category);
    });
}

export function buildMemberIncomeSummaries(
  records: ScopeAggregationRecord[],
  members: ReportMember[],
): MemberIncomeSummary[] {
  const memberNames = new Map(members.map((member) => [member.id, member.displayName]));
  const summaries = new Map<string, MemberIncomeSummary>();

  for (const record of records) {
    if (record.direction !== "income" || record.classificationType !== "income") {
      continue;
    }

    const key = record.memberId ?? "unassigned";
    const current = summaries.get(key) ?? {
      memberId: record.memberId,
      memberName: record.memberId
        ? memberNames.get(record.memberId) ?? "Unknown member"
        : "Unassigned",
      incomeTotal: 0,
      itemCount: 0,
    };
    current.incomeTotal = addMoney(current.incomeTotal, record.normalizedAmount);
    current.itemCount += 1;
    summaries.set(key, current);
  }

  return Array.from(summaries.values()).sort((left, right) => {
    const totalDifference = right.incomeTotal - left.incomeTotal;
    return totalDifference !== 0 ? totalDifference : left.memberName.localeCompare(right.memberName);
  });
}

function alignSpendingScopes(
  scopes: SpendingScopeSummary[],
  template: SpendingScopeSummary[],
) {
  const scopesByKey = new Map(scopes.map((scope) => [scope.key, scope]));

  return template.map((scope) => ({
    ...scope,
    expenseTotal: scopesByKey.get(scope.key)?.expenseTotal ?? 0,
    itemCount: scopesByKey.get(scope.key)?.itemCount ?? 0,
  }));
}

export function buildYearReportData(input: {
  year: number;
  workspaceCurrency: string;
  includedMonths: string[];
  records: YearAggregationRecord[];
  members: ReportMember[];
  completeness: MonthCompleteness[];
}): YearReportData {
  const completenessByMonth = new Map(
    input.completeness.map((completeness) => [completeness.month, completeness]),
  );
  const yearScopeTemplate = buildSpendingScopeSummaries(input.records, input.members);
  const months = input.includedMonths.map<YearMonthSummary>((month) => {
    const monthRecords = input.records.filter(
      (record) => getRecordMonthKey(record.eventDate) === month,
    );
    const completeness = completenessByMonth.get(month);
    const scopes = alignSpendingScopes(
      buildSpendingScopeSummaries(monthRecords, input.members),
      yearScopeTemplate,
    );
    const incomeTotal = sumMoney(
      monthRecords
        .filter((record) => record.direction === "income")
        .map((record) => record.normalizedAmount),
    );
    const expenseTotal = sumMoney(scopes.map((scope) => scope.expenseTotal));

    return {
      month,
      status: completeness?.status ?? "empty",
      pendingFx: completeness?.pendingFx ?? [],
      reviewedTransactionCount: completeness?.reviewedTransactionCount ?? 0,
      totalTransactionCount: completeness?.importedTransactionCount ?? 0,
      incomeTotal,
      expenseTotal,
      savingsTotal: subtractMoney(incomeTotal, expenseTotal),
      scopes,
    };
  });
  const monthCount = months.length;
  const incomeTotal = sumMoney(months.map((month) => month.incomeTotal));
  const expenseTotal = sumMoney(months.map((month) => month.expenseTotal));
  const savingsTotal = sumMoney(months.map((month) => month.savingsTotal));
  const totalScopes = yearScopeTemplate.map((scope) => ({
    ...scope,
    expenseTotal: sumMoney(
      months.map(
        (month) => month.scopes.find((monthScope) => monthScope.key === scope.key)?.expenseTotal ?? 0,
      ),
    ),
    itemCount: months.reduce(
      (total, month) =>
        total + (month.scopes.find((monthScope) => monthScope.key === scope.key)?.itemCount ?? 0),
      0,
    ),
  }));

  return {
    year: input.year,
    workspaceCurrency: input.workspaceCurrency,
    months,
    totals: {
      pendingFx: combinePendingFx(months.map((month) => month.pendingFx ?? [])),
      incomeTotal,
      expenseTotal,
      savingsTotal,
      scopes: totalScopes,
    },
    averages: {
      monthlyIncome: divideMoney(incomeTotal, monthCount),
      monthlyExpense: divideMoney(expenseTotal, monthCount),
      monthlySavings: divideMoney(savingsTotal, monthCount),
      scopes: totalScopes.map((scope) => ({
        ...scope,
        expenseTotal: divideMoney(scope.expenseTotal, monthCount),
        itemCount: scope.itemCount / Math.max(monthCount, 1),
      })),
    },
  };
}

function createEmptyMonthBucket(month: string): ReportingMonthBucket {
  return {
    month,
    incomeTotal: 0,
    expenseTotal: 0,
    savingsTotal: 0,
    itemCount: 0,
    importedTransactionCount: 0,
    manualEntryCount: 0,
  };
}

function getRecordMonthKey(value: string): MonthKey {
  return `${value.slice(0, 7)}-01` as MonthKey;
}

export function expenseEventSourceToLineItemSourceKind(
  sourceType: "transaction" | "manual" | "recurring",
): MonthlyReportLineItem["sourceKind"] {
  switch (sourceType) {
    case "transaction":
      return "imported_transaction";
    case "manual":
      return "one_time_manual";
    case "recurring":
      return "recurring_generated";
  }
}

export function accumulateCategoryBreakdown(records: ReportRecord[]) {
  const breakdown = new Map<string, MonthlyCategoryBreakdownItem>();

  for (const record of records) {
    const key = getCategoryLabel(record.category);
    const current = breakdown.get(key) ?? {
      category: key,
      incomeTotal: 0,
      expenseTotal: 0,
      netTotal: 0,
      itemCount: 0,
    };

    if (record.direction === "income") {
      current.incomeTotal += record.normalizedAmount;
      current.netTotal += record.normalizedAmount;
    } else {
      current.expenseTotal += record.normalizedAmount;
      current.netTotal -= record.normalizedAmount;
    }

    current.itemCount += 1;
    breakdown.set(key, current);
  }

  return Array.from(breakdown.values()).sort((left, right) => {
    const totalDiff = Math.abs(right.netTotal) - Math.abs(left.netTotal);
    return totalDiff !== 0 ? totalDiff : left.category.localeCompare(right.category);
  });
}

export function accumulateMemberBreakdown(
  records: ReportRecord[],
  memberNames: Map<string, string>,
) {
  const breakdown = new Map<string, MonthlyMemberBreakdownItem>();

  for (const record of records) {
    const key = record.memberId ?? "unassigned";
    const current = breakdown.get(key) ?? {
      memberId: record.memberId,
      memberName: record.memberId ? memberNames.get(record.memberId) ?? "Unknown member" : "Unassigned",
      incomeTotal: 0,
      expenseTotal: 0,
      netTotal: 0,
      itemCount: 0,
    };

    if (record.direction === "income") {
      current.incomeTotal += record.normalizedAmount;
      current.netTotal += record.normalizedAmount;
    } else {
      current.expenseTotal += record.normalizedAmount;
      current.netTotal -= record.normalizedAmount;
    }

    current.itemCount += 1;
    breakdown.set(key, current);
  }

  return Array.from(breakdown.values()).sort((left, right) => {
    const totalDiff = Math.abs(right.netTotal) - Math.abs(left.netTotal);
    return totalDiff !== 0 ? totalDiff : left.memberName.localeCompare(right.memberName);
  });
}

export function buildMonthBuckets(records: ReportRecord[], includedMonths: string[]) {
  const buckets = new Map<string, ReportingMonthBucket>(
    includedMonths.map((month) => [month, createEmptyMonthBucket(month)]),
  );

  for (const record of records) {
    const recordMonth = getRecordMonthKey(record.eventDate);
    const current = buckets.get(recordMonth);

    if (!current) {
      continue;
    }

    if (record.direction === "income") {
      current.incomeTotal += record.normalizedAmount;
      current.savingsTotal += record.normalizedAmount;
    } else {
      current.expenseTotal += record.normalizedAmount;
      current.savingsTotal -= record.normalizedAmount;
    }

    current.itemCount += 1;

    if (record.sourceKind === "imported_transaction") {
      current.importedTransactionCount += 1;
    } else {
      current.manualEntryCount += 1;
    }
  }

  return includedMonths.map((month) => buckets.get(month) ?? createEmptyMonthBucket(month));
}

export function summarizeBuckets(
  selectedMonth: string,
  reportingMode: ReportingViewMode,
  workspaceCurrency: string,
  buckets: ReportingMonthBucket[],
) {
  const incomeTotal = buckets.reduce((sum, bucket) => sum + bucket.incomeTotal, 0);
  const expenseTotal = buckets.reduce((sum, bucket) => sum + bucket.expenseTotal, 0);
  const importedTransactionCount = buckets.reduce(
    (sum, bucket) => sum + bucket.importedTransactionCount,
    0,
  );
  const manualEntryCount = buckets.reduce((sum, bucket) => sum + bucket.manualEntryCount, 0);
  const monthCount = buckets.length;

  return {
    selectedMonth,
    reportingMode,
    periodStartMonth: buckets[0]?.month ?? selectedMonth,
    periodEndMonth: buckets[buckets.length - 1]?.month ?? selectedMonth,
    workspaceCurrency,
    monthCount,
    incomeTotal,
    expenseTotal,
    savingsTotal: incomeTotal - expenseTotal,
    averageMonthlyIncome: monthCount > 0 ? incomeTotal / monthCount : 0,
    averageMonthlyExpense: monthCount > 0 ? expenseTotal / monthCount : 0,
    averageMonthlySavings: monthCount > 0 ? (incomeTotal - expenseTotal) / monthCount : 0,
    importedTransactionCount,
    manualEntryCount,
  };
}
