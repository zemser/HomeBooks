import { NextResponse } from "next/server";
import { z } from "zod";

import type { DbExecutor } from "@/db";
import { MONTH_CLOSE_SKIP_SUBJECT_TYPES } from "@/db/schema";
import {
  MonthCloseSubjectNotFoundError,
  MonthCloseValidationError,
  setAccountExpected,
  skipMonthExpectation,
  unskipMonthExpectation,
} from "@/features/month-close/actions";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { errorResponse } from "@/lib/logging/server";

const monthPattern = /^[1-9]\d{3}-(0[1-9]|1[0-2])-01$/;

const skipRequestSchema = z.object({
  month: z.string().regex(monthPattern, "Month must use YYYY-MM-01."),
  subjectType: z.enum(MONTH_CLOSE_SKIP_SUBJECT_TYPES),
  subjectId: z.string().uuid(),
}).strict();

const accountExpectedRequestSchema = z.object({
  accountId: z.string().uuid(),
  expected: z.boolean(),
  stopFromMonth: z.string().regex(monthPattern, "Stop month must use YYYY-MM-01.").optional(),
}).strict().refine((body) => !(body.expected && body.stopFromMonth), {
  message: "stopFromMonth is only allowed when expected is false.",
  path: ["stopFromMonth"],
});

export type MonthCloseOperation = "skip" | "unskip" | "set_account_expected";

export type RunInCurrentWorkspace = <T>(
  callback: (context: CurrentWorkspaceContext, db: DbExecutor) => Promise<T>,
) => Promise<T>;

const OPERATION_FAILURE_MESSAGES: Record<MonthCloseOperation, string> = {
  skip: "Could not skip this month.",
  unskip: "Could not undo the skip.",
  set_account_expected: "Could not update the card.",
};

async function readJsonBody(request: Request) {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

function invalidPayload(issues: z.ZodError["issues"]) {
  return NextResponse.json(
    { error: issues[0]?.message ?? "Invalid monthly close payload." },
    { status: 400 },
  );
}

async function runOperation(
  operation: MonthCloseOperation,
  body: unknown,
  runInCurrentWorkspace: RunInCurrentWorkspace,
  today: Date,
) {
  if (operation === "set_account_expected") {
    const parsed = accountExpectedRequestSchema.safeParse(body);
    if (!parsed.success) return invalidPayload(parsed.error.issues);
    const result = await runInCurrentWorkspace((context, db) =>
      setAccountExpected(context, { ...parsed.data, today }, db),
    );
    return NextResponse.json(result);
  }

  const parsed = skipRequestSchema.safeParse(body);
  if (!parsed.success) return invalidPayload(parsed.error.issues);
  const result = await runInCurrentWorkspace((context, db) =>
    operation === "skip"
      ? skipMonthExpectation(context, parsed.data, db)
      : unskipMonthExpectation(context, parsed.data, db),
  );
  return NextResponse.json(result);
}

export async function respondToMonthCloseRequest(
  request: Request,
  operation: MonthCloseOperation,
  runInCurrentWorkspace: RunInCurrentWorkspace,
  today: Date = new Date(),
) {
  try {
    return await runOperation(operation, await readJsonBody(request), runInCurrentWorkspace, today);
  } catch (error) {
    const notFound = error instanceof MonthCloseSubjectNotFoundError;
    const validation = error instanceof MonthCloseValidationError;
    return errorResponse({
      error,
      request,
      route: "/api/month-close",
      message: `Failed to ${operation.replaceAll("_", " ")}`,
      clientMessage: notFound || validation ? error.message : OPERATION_FAILURE_MESSAGES[operation],
      status: notFound ? 404 : validation ? 400 : 500,
    });
  }
}
