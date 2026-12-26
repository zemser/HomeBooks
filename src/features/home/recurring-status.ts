import type {
  RecurringMonthStatus,
  WorkspaceHomeRecurringStatus,
} from "@/features/home/types";
import type {
  GeneratedManualEntryItem,
  RecurringEntryItem,
  RecurringEntryVersionItem,
} from "@/features/recurring/types";

type RecurringRuleForStatus = Pick<RecurringEntryItem, "id" | "title" | "active"> & {
  versions: Pick<
    RecurringEntryVersionItem,
    "effectiveStartMonth" | "effectiveEndMonth" | "recurrenceRule"
  >[];
};

type GeneratedRowForStatus = Pick<GeneratedManualEntryItem, "sourceId" | "valuationState">;

type DeriveRecurringMonthStatusInput = {
  month: string;
  currentMonth: string;
  rules: RecurringRuleForStatus[];
  generatedRows: GeneratedRowForStatus[];
};

function ruleGeneratesRowInMonth(rule: RecurringRuleForStatus, month: string) {
  if (!rule.active) {
    return false;
  }

  const coveringVersion = rule.versions.find(
    (version) =>
      version.effectiveStartMonth <= month &&
      (!version.effectiveEndMonth || version.effectiveEndMonth >= month),
  );

  return coveringVersion?.recurrenceRule === "monthly";
}

function resolveRecurringStatus(input: {
  isFutureMonth: boolean;
  expectedRuleCount: number;
  missingRuleCount: number;
  pendingFxCount: number;
}): RecurringMonthStatus {
  if (input.expectedRuleCount === 0 && input.pendingFxCount === 0) {
    return "none";
  }
  if (input.isFutureMonth) {
    return "upcoming";
  }
  if (input.missingRuleCount > 0) {
    return "missing";
  }
  if (input.pendingFxCount > 0) {
    return "pending_fx";
  }
  return "complete";
}

export function deriveRecurringMonthStatus({
  month,
  currentMonth,
  rules,
  generatedRows,
}: DeriveRecurringMonthStatusInput): WorkspaceHomeRecurringStatus {
  const expectedRules = rules.filter((rule) => ruleGeneratesRowInMonth(rule, month));
  const generatedSourceIds = new Set(generatedRows.map((row) => row.sourceId));
  const isFutureMonth = month > currentMonth;
  const missingRuleTitles = isFutureMonth
    ? []
    : expectedRules.filter((rule) => !generatedSourceIds.has(rule.id)).map((rule) => rule.title);
  const pendingFxCount = generatedRows.filter((row) => row.valuationState === "pending").length;

  return {
    month,
    monthTiming: isFutureMonth ? "future" : month === currentMonth ? "current" : "past",
    status: resolveRecurringStatus({
      isFutureMonth,
      expectedRuleCount: expectedRules.length,
      missingRuleCount: missingRuleTitles.length,
      pendingFxCount,
    }),
    expectedRuleCount: expectedRules.length,
    missingRuleTitles,
    pendingFxCount,
  };
}
