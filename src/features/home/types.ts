import type { InvestmentPortfolioSummaryView } from "@/features/investments/holdings-table";
import type {
  MonthCompleteness,
  MonthlyCategoryScopeBreakdownItem,
  MonthlyReportSummary,
  ReportingViewMode,
  SpendingScopeSummary,
} from "@/features/reporting/monthly-report";

export type WorkspaceHomeImportActivity = {
  id: string;
  originalFilename: string;
  importStatus: string;
  createdAt: string;
  completedAt: string | null;
  sourceName: string | null;
  transactionCount: number;
  reviewedTransactionCount: number;
  reviewPendingCount: number;
  earliestTransactionDate: string | null;
  latestTransactionDate: string | null;
};

export type WorkspaceHomePrimarySnapshot = {
  workspaceName: string;
  setup: {
    activeMemberCount: number;
  };
  workflow: {
    importCount: number;
    latestTransactionMonth: string | null;
    reviewQueueCount: number;
  };
};

export type WorkspaceHomeReportingSnapshot = {
  workspaceName: string;
  workspaceCurrency: string;
  selectedMonth: string;
  reportingMode: ReportingViewMode;
  available: boolean;
  completeness: MonthCompleteness;
  monthSummary: MonthlyReportSummary | null;
  spendingScopes: SpendingScopeSummary[];
  topSpendingCategories: MonthlyCategoryScopeBreakdownItem[];
};

export type WorkspaceHomeActivitySnapshot = {
  latestImports: WorkspaceHomeImportActivity[];
};

export type AppShellSnapshot = {
  reviewQueueCount: number;
  activeMemberCount: number;
};

export type WorkspaceHomeInvestmentSnapshot = {
  workspaceCurrency: string;
  summary: InvestmentPortfolioSummaryView;
  accountCount: number;
  staleAccountCount: number;
};

export type RecurringMonthStatus = "none" | "upcoming" | "complete" | "missing" | "pending_fx";

export type RecurringRuleLineStatus = "waiting" | "due" | "skipped" | "entered";

export type RecurringRuleLine = {
  ruleId: string;
  title: string;
  ownerName: string | null;
  amountVaries: boolean;
  status: RecurringRuleLineStatus;
  enteredAmount: string | null;
  currency: string;
  suggestedAmount: string;
};

export type WorkspaceHomeRecurringStatus = {
  month: string;
  monthTiming: "past" | "current" | "future";
  status: RecurringMonthStatus;
  expectedRuleCount: number;
  missingRuleTitles: string[];
  pendingFxCount: number;
  ruleLines: RecurringRuleLine[];
};
