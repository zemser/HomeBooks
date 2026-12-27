import type { WorkspaceHomeRecurringStatus } from "@/features/home/types";
import type {
  MonthCompleteness,
  MonthCompletenessStatus,
} from "@/features/reporting/monthly-report";
import {
  formatMonthInputValue,
  formatReportMonthLabel,
  getMonthCompletenessNextAction,
  getMonthCompletenessPresentation,
  getMonthCompletenessProgressCopy,
} from "@/features/reporting/presentation";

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
>;

type CloseRecurringStatus = Pick<
  WorkspaceHomeRecurringStatus,
  "status" | "missingRuleTitles" | "pendingFxCount" | "expectedRuleCount"
>;

export const RECURRING_CUE_ANCHOR = "#home-recurring-cue";

function pluralize(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function isRecurringSettled(recurring: CloseRecurringStatus) {
  return recurring.status === "none" || recurring.status === "upcoming" || recurring.status === "complete";
}

function describeImportStep(completeness: CloseCompleteness) {
  const activityCounts = [
    completeness.importedTransactionCount > 0
      ? pluralize(completeness.importedTransactionCount, "imported transaction", "imported transactions")
      : null,
    completeness.manualEntryCount > 0
      ? pluralize(completeness.manualEntryCount, "manual entry", "manual entries")
      : null,
  ].filter((count) => count !== null);
  if (activityCounts.length === 0) {
    return "No imported or manual activity yet.";
  }
  return `${activityCounts.join(" and ")}.`;
}

function describeRecurringStep(recurring: CloseRecurringStatus, monthLabel: string) {
  switch (recurring.status) {
    case "none":
      return "No recurring rules cover this month.";
    case "upcoming":
      return `Recurring entries are added once ${monthLabel} begins.`;
    case "complete":
      return "Every recurring rule has its entry for this month.";
    case "missing":
      return `${pluralize(recurring.missingRuleTitles.length, "recurring rule is", "recurring rules are")} not added for ${monthLabel}.`;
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
  const reportLink = { href: `/reports?month=${monthKey}&mode=payment_date`, label: "View monthly report" };

  const importDone = completeness.importedTransactionCount > 0 || completeness.manualEntryCount > 0;
  const reviewDone =
    importDone &&
    completeness.pendingTransactionCount === 0 &&
    (completeness.unresolvedAttributionCount ?? 0) === 0;
  const recurringDone = reviewDone && isRecurringSettled(recurring);
  const [importState, reviewState, recurringState] = resolveStepStates([
    importDone,
    reviewDone,
    recurringDone,
  ]);

  const steps: MonthlyCloseStep[] = [
    {
      id: "import",
      label: "Import statements",
      state: importState,
      detail: describeImportStep(completeness),
      link: { href: "/transactions", label: "Import transactions" },
    },
    {
      id: "review",
      label: "Review & classify",
      state: reviewState,
      detail: importDone
        ? getMonthCompletenessProgressCopy(completeness)
        : "Starts once the month has activity.",
      link: reviewState === "current"
        ? getMonthCompletenessNextAction(completeness, month)
        : reviewDone
          ? { href: `/transactions/all?month=${monthKey}`, label: "View transactions" }
          : { href: `/transactions/review?month=${monthKey}`, label: "Open review queue" },
    },
    {
      id: "recurring",
      label: "Confirm recurring & review report",
      state: recurringState,
      detail: describeRecurringStep(recurring, monthLabel),
      link: recurringState === "current"
        ? { href: "/recurring", label: "Open recurring" }
        : { href: RECURRING_CUE_ANCHOR, label: "See recurring status" },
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
  tone: "info" | "positive" | "warning";
  badge: { label: string; tone: "neutral" | "positive" | "warning" } | null;
  titleSuffix: string | null;
};

const COMPLETENESS_BANNER_TONE: Record<MonthCompletenessStatus, MonthlyCloseHeadline["tone"]> = {
  complete: "positive",
  in_progress: "warning",
  empty: "info",
};

const PRESENTATION_BADGE_TONE: Record<"success" | "warning" | "neutral", "positive" | "warning" | "neutral"> = {
  success: "positive",
  warning: "warning",
  neutral: "neutral",
};

export function getMonthlyCloseHeadline(
  completeness: Pick<CloseCompleteness, "status">,
  recurring: Pick<CloseRecurringStatus, "status">,
): MonthlyCloseHeadline {
  if (completeness.status === "complete" && recurring.status === "missing") {
    return { tone: "warning", badge: null, titleSuffix: "Recurring not added" };
  }
  if (completeness.status === "complete" && recurring.status === "pending_fx") {
    return { tone: "warning", badge: null, titleSuffix: "Recurring awaiting conversion" };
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
