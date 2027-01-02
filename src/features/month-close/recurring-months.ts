import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";

import type { DbExecutor } from "@/db";
import { manualEntries, monthCloseSkips } from "@/db/schema";
import { deriveRecurringMonthStatus } from "@/features/home/recurring-status";
import type { WorkspaceHomeRecurringStatus } from "@/features/home/types";
import { listGeneratedManualEntries, listRecurringEntries } from "@/features/recurring/queries";
import { currentMonthString } from "@/features/recurring/utils";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { addMonths, monthKey } from "@/lib/dates/months";

async function listLastEnteredAmounts(
  context: CurrentWorkspaceContext,
  ruleIds: string[],
  db: DbExecutor,
) {
  if (ruleIds.length === 0) {
    return new Map<string, string>();
  }
  const rows = await db
    .selectDistinctOn([manualEntries.sourceId], {
      ruleId: manualEntries.sourceId,
      amount: manualEntries.originalAmount,
    })
    .from(manualEntries)
    .where(and(
      eq(manualEntries.workspaceId, context.workspaceId),
      eq(manualEntries.sourceType, "recurring_generated"),
      inArray(manualEntries.sourceId, ruleIds),
    ))
    .orderBy(manualEntries.sourceId, desc(manualEntries.eventDate));
  return new Map(rows.flatMap((row) => (row.ruleId ? [[row.ruleId, row.amount] as const] : [])));
}

export async function getRecurringMonthStatuses(
  context: CurrentWorkspaceContext,
  months: string[],
  db: DbExecutor,
  { now = new Date(), withLastEnteredAmounts = false }: { now?: Date; withLastEnteredAmounts?: boolean } = {},
): Promise<Map<string, WorkspaceHomeRecurringStatus>> {
  if (months.length === 0) {
    return new Map();
  }

  const sortedMonths = [...months].sort();
  const firstMonth = sortedMonths[0];
  const lastMonth = sortedMonths[sortedMonths.length - 1];
  const nextMonthStart = monthKey(addMonths(new Date(`${lastMonth}T00:00:00.000Z`), 1));
  const [rules, generatedRows, skips] = await Promise.all([
    listRecurringEntries(context, db),
    listGeneratedManualEntries(context, { startMonth: firstMonth, endMonth: lastMonth }, db),
    db
      .select({ ruleId: monthCloseSkips.subjectId, month: monthCloseSkips.month })
      .from(monthCloseSkips)
      .where(and(
        eq(monthCloseSkips.workspaceId, context.workspaceId),
        eq(monthCloseSkips.subjectType, "recurring_rule"),
        gte(monthCloseSkips.month, firstMonth),
        lt(monthCloseSkips.month, nextMonthStart),
      )),
  ]);
  const lastEnteredAmounts = withLastEnteredAmounts
    ? await listLastEnteredAmounts(context, rules.filter((rule) => rule.amountVaries).map((rule) => rule.id), db)
    : undefined;
  const currentMonth = currentMonthString(now);

  return new Map(months.map((month) => [month, deriveRecurringMonthStatus({
    month,
    currentMonth,
    rules,
    generatedRows: generatedRows.filter((row) => row.eventDate === month),
    skippedRuleIds: skips.filter((skip) => skip.month === month).map((skip) => skip.ruleId),
    lastEnteredAmounts,
  })]));
}
