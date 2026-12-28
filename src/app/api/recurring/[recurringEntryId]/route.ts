import { NextResponse } from "next/server";
import { z } from "zod";

import { CLASSIFICATION_TYPES } from "@/features/expenses/constants";
import { EVENT_KINDS, NORMALIZATION_MODES } from "@/features/recurring/constants";
import {
  RecurringSettlementConflictError,
  deleteRecurringEntry,
  updateRecurringEntry,
} from "@/features/recurring/service";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";
import { WorkspaceCategoryInputError } from "@/features/workspaces/categories";
import { errorResponse } from "@/lib/logging/server";


const updateSchema = z.object({
  title: z.string().trim().min(1),
  eventKind: z.enum(EVENT_KINDS),
  personalOwnerMemberId: z.string().uuid().optional().nullable(),
  payerMemberId: z.string().uuid().optional().nullable(),
  receivedByMemberId: z.string().uuid().optional().nullable(),
  classificationType: z.enum(CLASSIFICATION_TYPES),
  splitForSettlement: z.boolean().optional().default(false),
  category: z.string().trim().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  active: z.boolean(),
  amountVaries: z.boolean().optional(),
  effectiveStartMonth: z.string().trim().min(1).optional(),
  versionUpdate: z.object({
    versionId: z.string().uuid(),
    amount: z.coerce.number().positive(),
    currency: z.string().trim().length(3),
    normalizationMode: z.enum(NORMALIZATION_MODES),
    notes: z.string().trim().optional().nullable(),
  }).optional(),
});

type RouteProps = {
  params: Promise<{
    recurringEntryId: string;
  }>;
};

export async function PATCH(request: Request, { params }: RouteProps) {
  try {
    const body = await request.json();
    const parsed = updateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Invalid recurring update payload.",
        },
        { status: 400 },
      );
    }

    const { recurringEntryId } = await params;
    const result = await withCurrentWorkspaceDb((context, db) =>
      updateRecurringEntry(context, recurringEntryId, parsed.data, db),
    );

    return NextResponse.json(result);
  } catch (error) {
    return errorResponse({
      error,
      request,
      route: "/api/recurring/[recurringEntryId]",
      message: "Failed to update recurring entry",
      clientMessage: error instanceof Error ? error.message : "Failed to update recurring entry.",
      status: error instanceof RecurringSettlementConflictError ? 409 : error instanceof WorkspaceCategoryInputError ? 400 : 500,
    });
  }
}

export async function DELETE(request: Request, { params }: RouteProps) {
  try {
    const { recurringEntryId } = await params;
    const result = await withCurrentWorkspaceDb((context, db) =>
      deleteRecurringEntry(context, recurringEntryId, db),
    );

    return NextResponse.json(result);
  } catch (error) {
    return errorResponse({
      error,
      request,
      route: "/api/recurring/[recurringEntryId]",
      message: "Failed to delete recurring entry",
      status: error instanceof RecurringSettlementConflictError ? 409 : 500,
      clientMessage: error instanceof Error ? error.message : "Failed to delete recurring entry.",
    });
  }
}
