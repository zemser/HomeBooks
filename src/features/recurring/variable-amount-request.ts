import { NextResponse } from "next/server";
import { z } from "zod";

import type { RunInCurrentWorkspace } from "@/features/month-close/requests";
import {
  recordVariableRecurringAmount,
  VariableRecurringAmountError,
} from "@/features/recurring/variable-amounts";
import { errorResponse } from "@/lib/logging/server";

const ROUTE = "/api/recurring/[recurringEntryId]/amounts";

const amountRequestSchema = z.object({
  month: z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])-01$/, "Month must use YYYY-MM-01."),
  amount: z.string().trim().min(1, "Enter an amount greater than 0.").max(20, "Enter a smaller amount."),
}).strict();

async function readJsonBody(request: Request) {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export async function respondToVariableAmountRequest(
  request: Request,
  recurringEntryId: string,
  runInCurrentWorkspace: RunInCurrentWorkspace,
  today: Date = new Date(),
) {
  if (!z.string().uuid().safeParse(recurringEntryId).success) {
    return NextResponse.json({ error: "Recurring rule not found." }, { status: 404 });
  }
  const parsed = amountRequestSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid recurring amount payload." },
      { status: 400 },
    );
  }

  try {
    const result = await runInCurrentWorkspace((context, db) =>
      recordVariableRecurringAmount(context, { recurringEntryId, ...parsed.data }, db, today),
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const known = error instanceof VariableRecurringAmountError;
    return errorResponse({
      error,
      request,
      route: ROUTE,
      message: "Failed to record recurring amount",
      clientMessage: known ? error.message : "Could not save the amount.",
      status: known ? error.status : 500,
    });
  }
}
