import type { BadgeTone } from "@/components/ui/badge";
import type { StatusBannerTone } from "@/components/ui/status-banner";
import type { AccountExpectationLine, NotExpectedAccount } from "@/features/month-close/expectations";
import type {
  RecurringMonthStatus,
  RecurringRuleLine,
  WorkspaceHomeRecurringStatus,
} from "@/features/home/types";
import type {
  MonthCompleteness,
  MonthCompletenessStatus,
} from "@/features/reporting/monthly-report";
import {
  describeWaitingLines,
  formatMonthInputValue,
  MONTH_CLOSE_RECURRING_ID,
  formatReportMonthLabel,
  getMonthCompletenessNextAction,
  getMonthCompletenessPresentation,
  getMonthCompletenessProgressCopy,
} from "@/features/reporting/presentation";
import { DEFAULT_REPORTING_VIEW_MODE } from "@/features/reporting/report-values";

export type MonthlyCloseStepId = "import" | "review" | "recurring";

export type MonthlyCloseStepState = "done" | "current" | "upcoming";

export type MonthlyCloseLink = {
  href: string;
  label: string;
};

export type MonthlyCloseStep = {
  id: MonthlyCloseStepId;
  label: string;
  state: MonthlyCloseStepState;
  detail: string;
  link: MonthlyCloseLink;
  accountLines?: AccountExpectationLine[];
  notExpectedAccounts?: NotExpectedAccount[];
  showAccountOwners?: boolean;
  recurringLines?: RecurringRuleLine[];
};

export type MonthlyCloseSteps = {
  steps: MonthlyCloseStep[];
  currentStep: MonthlyCloseStep | null;
  currentAction: MonthlyCloseLink;
};

type CloseCompleteness = Pick<
  MonthCompleteness,
  | "status"
  | "importedTransactionCount"
  | "reviewedTransactionCount"
  | "pendingTransactionCount"
  | "unresolvedAttributionCount"
  | "manualEntryCount"
  | "pendingFx"
  | "waitingAccountCount"
  | "dueAccountCount"
  | "waitingRecurringCount"
  | "expectedAccounts"
  | "notExpectedAccounts"
  | "showAccountOwners"
>;

type CloseRecurringStatus = Pick<
  WorkspaceHomeRecurringStatus,
  "status" | "missingRuleTitles" | "pendingFxCount"
> & Partial<Pick<WorkspaceHomeRecurringStatus, "ruleLines">>;

export const RECURRING_CUE_ID = "home-recurring-cue";

const PENDING_FX_NOTE = "Some amounts are awaiting currency conversion.";

const RECURRING_WARNING_SUFFIX: Partial<Record<RecurringMonthStatus, string>> = {
  missing: "Recurring not added",
  pending_fx: "Recurring awaiting conversion",
};

function pluralize(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function describeImportActivity(completeness: CloseCompleteness) {
  const activityCounts: string[] = [];
  if (completeness.importedTransactionCount > 0) {
    activityCounts.push(pluralize(completeness.importedTransactionCount, "imported transaction", "imported transactions"));
  }
  if (completeness.manualEntryCount > 0) {
    activityCounts.push(pluralize(completeness.manualEntryCount, "manual entry", "manual entries"));
  }
  if (activityCounts.length === 0) {
    return "No imported or manual activity yet.";
  }
  return `${activityCounts.join(" and ")}.`;
}

function describeReviewStep(
  completeness: CloseCompleteness,
  { hasActivity, reviewDone, hasPendingFx }: { hasActivity: boolean; reviewDone: boolean; hasPendingFx: boolean },
) {
  if (!hasActivity) {
    return "Starts once the month has activity.";
  }
  const hasWaitingLines = (completeness.waitingAccountCount ?? 0) > 0
    || (completeness.dueAccountCount ?? 0) > 0
    || (completeness.waitingRecurringCount ?? 0) > 0;
  if (reviewDone && (hasPendingFx || hasWaitingLines)) {
    const reviewCopy = completeness.importedTransactionCount > 0
      ? `All ${pluralize(completeness.importedTransactionCount, "imported transaction is", "imported transactions are")} classified.`
      : "No imported transactions need review.";
    return hasPendingFx ? `${reviewCopy} ${PENDING_FX_NOTE}` : reviewCopy;
  }
  return getMonthCompletenessProgressCopy({
    ...completeness,
    waitingAccountCount: 0,
    dueAccountCount: 0,
    waitingRecurringCount: 0,
  });
}

function getReviewStepLink(
  completeness: CloseCompleteness,
  { state, reviewDone, month }: { state: MonthlyCloseStepState; reviewDone: boolean; month: string },
): MonthlyCloseLink {
  const monthKey = formatMonthInputValue(month);
  if (state === "current") {
    return getMonthCompletenessNextAction(completeness, month);
  }
  if (reviewDone) {
    return { href: `/transactions/all?month=${monthKey}`, label: "View transactions" };
  }
  return { href: `/transactions/review?month=${monthKey}`, label: "Open review queue" };
}

function getRecurringStepLink(
  { state, recurringSettled, reportLink, missingLines }: {
    state: MonthlyCloseStepState;
    recurringSettled: boolean;
    reportLink: MonthlyCloseLink;
    missingLines: RecurringRuleLine[];
  },
): MonthlyCloseLink {
  if (state !== "current") {
    return { href: `#${RECURRING_CUE_ID}`, label: "See recurring status" };
  }
  if (recurringSettled) {
    return reportLink;
  }
  if (missingLines.length > 0 && missingLines.every((line) => line.amountVaries)) {
    return { href: `#${MONTH_CLOSE_RECURRING_ID}`, label: "Enter recurring amounts" };
  }
  return { href: "/recurring", label: "Open recurring" };
}

function listMissingRuleLines(recurring: CloseRecurringStatus) {
  return (recurring.ruleLines ?? []).filter((line) => line.status === "waiting" || line.status === "due");
}

function describeRecurringStep(recurring: CloseRecurringStatus, monthLabel: string) {
  switch (recurring.status) {
    case "none":
      return "No recurring rules cover this month.";
    case "upcoming":
      return `Recurring entries are added once ${monthLabel} begins.`;
    case "complete":
      return "Every recurring rule has its entry for this month.";
    case "missing": {
      const missingLines = listMissingRuleLines(recurring);
      if (missingLines.length > 0 && missingLines.every((line) => line.amountVaries)) {
        return `${pluralize(missingLines.length, "recurring amount", "recurring amounts")} to enter for ${monthLabel}.`;
      }
      return `${pluralize(recurring.missingRuleTitles.length, "recurring rule is", "recurring rules are")} not added for ${monthLabel}.`;
    }
    case "pending_fx":
      return `${pluralize(recurring.pendingFxCount, "recurring entry awaits", "recurring entries await")} currency conversion.`;
  }
}

function resolveStepStates(doneFlags: boolean[]): MonthlyCloseStepState[] {
  const currentIndex = doneFlags.indexOf(false);
  return doneFlags.map((_, index) => {
    if (currentIndex === -1 || index < currentIndex) return "done";
    return index === currentIndex ? "current" : "upcoming";
  });
}

export function buildMonthlyCloseSteps(
  completeness: CloseCompleteness,
  recurring: CloseRecurringStatus,
  month: string,
): MonthlyCloseSteps {
  const monthKey = formatMonthInputValue(month);
  const monthLabel = formatReportMonthLabel(month);
  const reportLink = { href: `/reports?month=${monthKey}&mode=${DEFAULT_REPORTING_VIEW_MODE}`, label: "View monthly report" };

  const hasPendingFx = (completeness.pendingFx?.length ?? 0) > 0;
  const recurringSettled = !RECURRING_WARNING_SUFFIX[recurring.status];
  const hasActivity = completeness.importedTransactionCount > 0 || completeness.manualEntryCount > 0;
  const hasWaitingAccounts = (completeness.waitingAccountCount ?? 0) > 0 || (completeness.dueAccountCount ?? 0) > 0;
  const importDone = hasActivity && !hasWaitingAccounts;
  const reviewDone =
    hasActivity &&
    completeness.pendingTransactionCount === 0 &&
    (completeness.unresolvedAttributionCount ?? 0) === 0;
  const recurringDone = reviewDone && recurringSettled && !hasPendingFx;
  const [importState, reviewState, recurringState] = resolveStepStates([
    importDone,
    reviewDone,
    recurringDone,
  ]);

  const recurringDetail = describeRecurringStep(recurring, monthLabel);
  const recurringLines = recurring.ruleLines ?? [];
  const missingLines = listMissingRuleLines(recurring);
  const steps: MonthlyCloseStep[] = [
    {
      id: "import",
      label: "Import statements",
      state: importState,
      detail: describeImportActivity(completeness),
      link: { href: "/transactions", label: hasWaitingAccounts ? "Import statements" : "Import transactions" },
      accountLines: completeness.expectedAccounts ?? [],
      notExpectedAccounts: completeness.notExpectedAccounts ?? [],
      showAccountOwners: completeness.showAccountOwners ?? false,
    },
    {
      id: "review",
      label: "Review & classify",
      state: reviewState,
      detail: describeReviewStep(completeness, { hasActivity, reviewDone, hasPendingFx }),
      link: getReviewStepLink(completeness, { state: reviewState, reviewDone, month }),
    },
    {
      id: "recurring",
      label: "Confirm recurring & review report",
      state: recurringState,
      detail: recurringSettled && hasPendingFx ? `${recurringDetail} ${PENDING_FX_NOTE}` : recurringDetail,
      link: getRecurringStepLink({ state: recurringState, recurringSettled, reportLink, missingLines }),
      recurringLines,
      showAccountOwners: completeness.showAccountOwners ?? false,
    },
  ];

  const currentStep = steps.find((step) => step.state === "current") ?? null;
  return {
    steps,
    currentStep,
    currentAction: currentStep?.link ?? reportLink,
  };
}

export type MonthlyCloseHeadline = {
  tone: StatusBannerTone;
  badge: { label: string; tone: BadgeTone } | null;
  titleSuffix: string | null;
};

const COMPLETENESS_BANNER_TONE: Record<MonthCompletenessStatus, StatusBannerTone> = {
  complete: "positive",
  in_progress: "warning",
  empty: "info",
};

const PRESENTATION_BADGE_TONE: Record<"success" | "warning" | "neutral", BadgeTone> = {
  success: "positive",
  warning: "warning",
  neutral: "neutral",
};

export function getMonthlyCloseHeadline(
  completeness: Pick<CloseCompleteness, "status" | "waitingAccountCount" | "dueAccountCount" | "waitingRecurringCount">,
  recurring: Pick<CloseRecurringStatus, "status">,
): MonthlyCloseHeadline {
  const recurringWarning = RECURRING_WARNING_SUFFIX[recurring.status];
  if (completeness.status === "complete" && recurringWarning) {
    return { tone: "warning", badge: null, titleSuffix: recurringWarning };
  }
  const waiting = {
    statements: completeness.waitingAccountCount ?? 0,
    dueStatements: completeness.dueAccountCount ?? 0,
    recurring: completeness.waitingRecurringCount ?? 0,
  };
  if (completeness.status === "in_progress" && (waiting.statements > 0 || waiting.dueStatements > 0 || waiting.recurring > 0)) {
    return {
      tone: "warning",
      badge: { label: describeWaitingLines(waiting), tone: "warning" },
      titleSuffix: null,
    };
  }
  const presentation = getMonthCompletenessPresentation(completeness.status);
  return {
    tone: COMPLETENESS_BANNER_TONE[completeness.status],
    badge: {
      label: completeness.status === "complete" ? "Month ready" : presentation.label,
      tone: PRESENTATION_BADGE_TONE[presentation.tone],
    },
    titleSuffix: null,
  };
}
