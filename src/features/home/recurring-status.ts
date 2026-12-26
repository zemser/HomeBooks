import type { WorkspaceHomeRecurringStatus } from "@/features/home/types";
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

export function deriveRecurringMonthStatus({
  month,
  rules,
  generatedRows,
}: DeriveRecurringMonthStatusInput): WorkspaceHomeRecurringStatus {
  const expectedRules = rules.filter((rule) => ruleGeneratesRowInMonth(rule, month));
  const generatedSourceIds = new Set(generatedRows.map((row) => row.sourceId));
  const missingRuleTitles = expectedRules
    .filter((rule) => !generatedSourceIds.has(rule.id))
    .map((rule) => rule.title);
  const pendingFxCount = generatedRows.filter((row) => row.valuationState === "pending").length;

  const status: WorkspaceHomeRecurringStatus["status"] =
    missingRuleTitles.length > 0
      ? "missing"
      : pendingFxCount > 0
        ? "pending_fx"
        : expectedRules.length > 0
          ? "complete"
          : "none";

  return {
    month,
    status,
    expectedRuleCount: expectedRules.length,
    missingRuleTitles,
    pendingFxCount,
  };
}
