import { type ClassificationType } from "@/features/expenses/constants";
import type { AccountExpectationLine, NotExpectedAccount } from "@/features/month-close/expectations";
import { type PendingFxAmount } from "./pending-fx";
import { type ReportingViewMode } from "./report-values";

export type ReportDirection = "income" | "expense";

export type MonthlyReportSummary = {
  selectedMonth: string;
  reportingMode: ReportingViewMode;
  workspaceCurrency: string;
  incomeTotal: number;
  expenseTotal: number;
  savingsTotal: number;
  importedTransactionCount: number;
  manualEntryCount: number;
};

export type MonthCompletenessStatus = "empty" | "in_progress" | "complete";

export type MonthCompleteness = {
  pendingFx?: PendingFxAmount[];
  pendingOutflowTotal?: number;
  unresolvedAttributionCount?: number;
  placeholderFxTransactionCount?: number;
  month: string;
  status: MonthCompletenessStatus;
  importedTransactionCount: number;
  reviewedTransactionCount: number;
  pendingTransactionCount: number;
  reportableTransactionCount: number;
  excludedTransactionCount: number;
  manualEntryCount: number;
  waitingAccountCount?: number;
  dueAccountCount?: number;
  waitingRecurringCount?: number;
  expectedAccounts?: AccountExpectationLine[];
  notExpectedAccounts?: NotExpectedAccount[];
  showAccountOwners?: boolean;
};

export type MonthCompletenessCounts = Omit<
  MonthCompleteness,
  "month" | "status" | "pendingTransactionCount"
>;

export type MonthlyCategoryBreakdownItem = {
  category: string;
  incomeTotal: number;
  expenseTotal: number;
  netTotal: number;
  itemCount: number;
};

export type MonthlyMemberBreakdownItem = {
  memberId: string | null;
  memberName: string;
  incomeTotal: number;
  expenseTotal: number;
  netTotal: number;
  itemCount: number;
};

export type SpendingScope = "personal" | "shared";

export type SpendingScopeSummary = {
  key: string;
  scope: SpendingScope;
  memberId: string | null;
  label: string;
  expenseTotal: number;
  itemCount: number;
};

export type CategoryScopeAmount = {
  scope: SpendingScope;
  memberId: string | null;
  amount: number;
  itemCount: number;
};

export type MonthlyCategoryScopeBreakdownItem = {
  categoryId: string | null;
  category: string;
  amounts: CategoryScopeAmount[];
  expenseTotal: number;
  itemCount: number;
};

export type MemberIncomeSummary = {
  memberId: string | null;
  memberName: string;
  incomeTotal: number;
  itemCount: number;
};

export type ReportMember = {
  id: string;
  displayName: string;
  isActive: boolean;
};

export type MonthlyReportLineItem = {
  id: string;
  sourceKind: "imported_transaction" | "one_time_manual" | "recurring_generated";
  sourceRecordId: string | null;
  sourceEventDate: string | null;
  sourceNormalizedAmount: number | null;
  title: string;
  eventDate: string;
  direction: ReportDirection;
  normalizedAmount: number;
  workspaceCurrency: string;
  classificationType: ClassificationType;
  category: string | null;
  categoryId: string | null;
  memberId: string | null;
  memberName: string | null;
  personalOwnerName: string | null;
  paidByName: string | null;
  receivedByName: string | null;
  fxDetails: {
    originalAmount: number;
    originalCurrency: string | null;
    settlementAmount: number | null;
    settlementCurrency: string | null;
    referenceMonth?: string | null;
    normalizationRateSource: string | null;
  } | null;
};

export type MonthlyReportData = {
  sliceMetadata: { members: ReportMember[]; categories: { id: string; name: string }[] };
  summary: MonthlyReportSummary;
  completeness: MonthCompleteness;
  spendingScopes: SpendingScopeSummary[];
  categoryScopeBreakdown: MonthlyCategoryScopeBreakdownItem[];
  memberIncome: MemberIncomeSummary[];
  categoryBreakdown: MonthlyCategoryBreakdownItem[];
  memberBreakdown: MonthlyMemberBreakdownItem[];
  lineItems: MonthlyReportLineItem[];
};

export type YearMonthSummary = {
  pendingFx?: PendingFxAmount[];
  month: string;
  status: MonthCompletenessStatus;
  reviewedTransactionCount: number;
  totalTransactionCount: number;
  incomeTotal: number;
  expenseTotal: number;
  savingsTotal: number;
  scopes: SpendingScopeSummary[];
};

export type YearReportData = {
  year: number;
  workspaceCurrency: string;
  months: YearMonthSummary[];
  totals: {
    pendingFx: PendingFxAmount[];
    incomeTotal: number;
    expenseTotal: number;
    savingsTotal: number;
    scopes: SpendingScopeSummary[];
  };
  averages: {
    monthlyIncome: number;
    monthlyExpense: number;
    monthlySavings: number;
    scopes: SpendingScopeSummary[];
  };
};

export type YearReportSource = {
  year: number;
  workspaceCurrency: string;
  includedMonths: string[];
  records: YearAggregationRecord[];
  members: ReportMember[];
  completeness: MonthCompleteness[];
  reportingMode: ReportingViewMode;
  throughMonth: string;
};

export type ReportingMonthBucket = {
  pendingFx?: PendingFxAmount[];
  month: string;
  incomeTotal: number;
  expenseTotal: number;
  savingsTotal: number;
  itemCount: number;
  importedTransactionCount: number;
  manualEntryCount: number;
};

export type ReportingPeriodSummary = {
  pendingFx?: PendingFxAmount[];
  selectedMonth: string;
  reportingMode: ReportingViewMode;
  periodStartMonth: string;
  periodEndMonth: string;
  workspaceCurrency: string;
  monthCount: number;
  incomeTotal: number;
  expenseTotal: number;
  savingsTotal: number;
  averageMonthlyIncome: number;
  averageMonthlyExpense: number;
  averageMonthlySavings: number;
  importedTransactionCount: number;
  manualEntryCount: number;
};

export type YearToDateReportData = {
  summary: ReportingPeriodSummary;
  months: ReportingMonthBucket[];
};

export type RollingTwelveReportData = {
  summary: ReportingPeriodSummary;
  months: ReportingMonthBucket[];
};

export type DashboardSnapshot = {
  selectedMonth: string;
  reportingMode: ReportingViewMode;
  workspaceCurrency: string;
  monthSummary: MonthlyReportSummary;
  rollingTwelveSummary: ReportingPeriodSummary;
  trailingMonths: ReportingMonthBucket[];
};

export type ReportRecord = {
  id: string;
  sourceKind: MonthlyReportLineItem["sourceKind"];
  sourceRecordId: string | null;
  sourceEventDate: string | null;
  sourceNormalizedAmount: number | null;
  title: string;
  eventDate: string;
  direction: ReportDirection;
  normalizedAmount: number;
  classificationType: ClassificationType;
  category: string | null;
  categoryId: string | null;
  memberId: string | null;
  personalOwnerMemberId: string | null;
  paidByMemberId: string | null;
  receivedByMemberId: string | null;
  fxDetails: MonthlyReportLineItem["fxDetails"];
};

export type ScopeAggregationRecord = Pick<
  ReportRecord,
  "classificationType" | "category" | "categoryId" | "memberId" | "direction" | "normalizedAmount"
>;

export type YearAggregationRecord = ScopeAggregationRecord & {
  eventDate: string;
};
