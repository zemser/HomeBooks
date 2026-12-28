import type {
  RecurringMonthStatus,
  RecurringRuleLine,
  RecurringRuleLineStatus,
  WorkspaceHomeRecurringStatus,
} from "@/features/home/types";
import type {
  GeneratedManualEntryItem,
  RecurringEntryItem,
  RecurringEntryVersionItem,
} from "@/features/recurring/types";

type RecurringRuleForStatus = Pick<RecurringEntryItem, "id" | "title" | "active" | "amountVaries"> &
  Partial<Pick<RecurringEntryItem, "personalOwnerName" | "receivedByName" | "payerMemberName">> & {
    versions: Pick<
      RecurringEntryVersionItem,
      "effectiveStartMonth" | "effectiveEndMonth" | "recurrenceRule" | "amount" | "currency"
    >[];
  };

type GeneratedRowForStatus = Pick<GeneratedManualEntryItem, "sourceId" | "valuationState"> &
  Partial<Pick<GeneratedManualEntryItem, "originalAmount" | "originalCurrency">>;

type DeriveRecurringMonthStatusInput = {
  month: string;
  currentMonth: string;
  rules: RecurringRuleForStatus[];
  generatedRows: GeneratedRowForStatus[];
  skippedRuleIds?: readonly string[];
  lastEnteredAmounts?: ReadonlyMap<string, string>;
};

function coveringMonthlyVersion(rule: RecurringRuleForStatus, month: string) {
  if (!rule.active) {
    return null;
  }

  const coveringVersion = rule.versions.find(
    (version) =>
      version.effectiveStartMonth <= month &&
      (!version.effectiveEndMonth || version.effectiveEndMonth >= month),
  );

  return coveringVersion?.recurrenceRule === "monthly" ? coveringVersion : null;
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

function resolveRuleOwnerName(rule: RecurringRuleForStatus) {
  return rule.personalOwnerName ?? rule.receivedByName ?? rule.payerMemberName ?? null;
}

function buildRuleLine(
  rule: RecurringRuleForStatus,
  version: RecurringRuleForStatus["versions"][number],
  input: {
    status: RecurringRuleLineStatus;
    generatedRow: GeneratedRowForStatus | undefined;
    lastEnteredAmount: string | undefined;
  },
): RecurringRuleLine {
  return {
    ruleId: rule.id,
    title: rule.title,
    ownerName: resolveRuleOwnerName(rule),
    amountVaries: rule.amountVaries,
    status: input.status,
    enteredAmount: input.generatedRow?.originalAmount ?? null,
    currency: input.generatedRow?.originalCurrency ?? version.currency,
    suggestedAmount: input.lastEnteredAmount ?? version.amount,
  };
}

export function deriveRecurringMonthStatus({
  month,
  currentMonth,
  rules,
  generatedRows,
  skippedRuleIds = [],
  lastEnteredAmounts,
}: DeriveRecurringMonthStatusInput): WorkspaceHomeRecurringStatus {
  const isFutureMonth = month > currentMonth;
  const skipped = new Set(skippedRuleIds);
  const generatedBySourceId = new Map(generatedRows.map((row) => [row.sourceId, row]));
  const missingRuleTitles: string[] = [];
  const ruleLines: RecurringRuleLine[] = [];
  let expectedRuleCount = 0;

  for (const rule of rules) {
    const version = coveringMonthlyVersion(rule, month);
    if (!version) continue;
    expectedRuleCount += 1;
    if (isFutureMonth) continue;

    const generatedRow = generatedBySourceId.get(rule.id);
    const status: RecurringRuleLineStatus | null = generatedRow
      ? rule.amountVaries ? "entered" : null
      : skipped.has(rule.id)
        ? "skipped"
        : month < currentMonth ? "waiting" : "due";
    if (status === "waiting" || status === "due") missingRuleTitles.push(rule.title);
    if (status) {
      ruleLines.push(buildRuleLine(rule, version, {
        status,
        generatedRow,
        lastEnteredAmount: lastEnteredAmounts?.get(rule.id),
      }));
    }
  }

  const pendingFxCount = generatedRows.filter((row) => row.valuationState === "pending").length;

  return {
    month,
    monthTiming: isFutureMonth ? "future" : month === currentMonth ? "current" : "past",
    status: resolveRecurringStatus({
      isFutureMonth,
      expectedRuleCount,
      missingRuleCount: missingRuleTitles.length,
      pendingFxCount,
    }),
    expectedRuleCount,
    missingRuleTitles,
    pendingFxCount,
    ruleLines,
  };
}

export function countWaitingRuleLines(lines: readonly Pick<RecurringRuleLine, "status">[] | undefined) {
  return (lines ?? []).filter((line) => line.status === "waiting").length;
}
