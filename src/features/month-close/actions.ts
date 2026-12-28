import { and, eq } from "drizzle-orm";

import type { DbExecutor } from "@/db";
import {
  financialAccounts,
  manualRecurringExpenses,
  monthCloseSkips,
  type MonthCloseSkipSubjectType,
} from "@/db/schema";
import { currentMonthString } from "@/features/recurring/utils";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export class MonthCloseSubjectNotFoundError extends Error {
  constructor(subjectType: MonthCloseSkipSubjectType) {
    super(subjectType === "account" ? "Account not found." : "Recurring rule not found.");
    this.name = "MonthCloseSubjectNotFoundError";
  }
}

export type MonthCloseSkipInput = {
  month: string;
  subjectType: MonthCloseSkipSubjectType;
  subjectId: string;
};

async function subjectBelongsToWorkspace(
  context: CurrentWorkspaceContext,
  { subjectType, subjectId }: Pick<MonthCloseSkipInput, "subjectType" | "subjectId">,
  db: DbExecutor,
) {
  const subjectTable = subjectType === "account" ? financialAccounts : manualRecurringExpenses;
  const [subject] = await db
    .select({ id: subjectTable.id })
    .from(subjectTable)
    .where(and(eq(subjectTable.id, subjectId), eq(subjectTable.workspaceId, context.workspaceId)))
    .limit(1);
  return Boolean(subject);
}

async function assertSubjectBelongsToWorkspace(
  context: CurrentWorkspaceContext,
  input: Pick<MonthCloseSkipInput, "subjectType" | "subjectId">,
  db: DbExecutor,
) {
  if (!(await subjectBelongsToWorkspace(context, input, db))) {
    throw new MonthCloseSubjectNotFoundError(input.subjectType);
  }
}

export async function skipMonthExpectation(
  context: CurrentWorkspaceContext,
  input: MonthCloseSkipInput,
  db: DbExecutor,
) {
  await assertSubjectBelongsToWorkspace(context, input, db);
  await db
    .insert(monthCloseSkips)
    .values({
      workspaceId: context.workspaceId,
      month: input.month,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      skippedByUserId: context.userId,
    })
    .onConflictDoNothing();
  return { ...input, skipped: true };
}

export async function unskipMonthExpectation(
  context: CurrentWorkspaceContext,
  input: MonthCloseSkipInput,
  db: DbExecutor,
) {
  await assertSubjectBelongsToWorkspace(context, input, db);
  await db
    .delete(monthCloseSkips)
    .where(and(
      eq(monthCloseSkips.workspaceId, context.workspaceId),
      eq(monthCloseSkips.month, input.month),
      eq(monthCloseSkips.subjectType, input.subjectType),
      eq(monthCloseSkips.subjectId, input.subjectId),
    ));
  return { ...input, skipped: false };
}

export async function setAccountExpected(
  context: CurrentWorkspaceContext,
  { accountId, expected, today }: { accountId: string; expected: boolean; today: Date },
  db: DbExecutor,
) {
  const [account] = await db
    .update(financialAccounts)
    .set({ expectedUntilMonth: expected ? null : currentMonthString(today), updatedAt: new Date() })
    .where(and(eq(financialAccounts.id, accountId), eq(financialAccounts.workspaceId, context.workspaceId)))
    .returning({ accountId: financialAccounts.id, expectedUntilMonth: financialAccounts.expectedUntilMonth });
  if (!account) {
    throw new MonthCloseSubjectNotFoundError("account");
  }
  return account;
}
