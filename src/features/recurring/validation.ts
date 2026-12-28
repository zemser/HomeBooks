import type { DbExecutor } from "@/db";
import type { ClassificationType } from "@/features/expenses/constants";
import {
  getEventKindClassificationValidationMessage,
  getMemberAttributionValidationMessage,
  getSplitForSettlementValidationMessage,
} from "@/features/expenses/payer";
import { listWorkspaceMembers } from "@/features/expenses/queries";
import type { EventKind } from "@/features/recurring/constants";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export function normalizeOptionalText(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function assertWorkspaceMember(
  context: CurrentWorkspaceContext,
  memberId: string | null,
  db: DbExecutor,
) {
  if (!memberId) {
    return;
  }

  const members = await listWorkspaceMembers(context, db);
  const exists = members.some((member) => member.id === memberId);

  if (!exists) {
    throw new Error("Selected member does not belong to the current workspace.");
  }
}

export function validateRecurringClassification(input: {
  eventKind: EventKind;
  classificationType: ClassificationType;
  personalOwnerMemberId: string | null;
  payerMemberId: string | null;
  receivedByMemberId: string | null;
  splitForSettlement?: boolean | null;
  activeMemberCount: number;
}) {
  const eventKindValidationMessage = getEventKindClassificationValidationMessage(input);

  if (eventKindValidationMessage) {
    throw new Error(eventKindValidationMessage);
  }

  const memberValidationMessage = getMemberAttributionValidationMessage({
    classificationType: input.classificationType,
    personalOwnerMemberId: input.personalOwnerMemberId,
    paidByMemberId: input.payerMemberId,
    receivedByMemberId: input.receivedByMemberId,
  });

  if (memberValidationMessage) {
    throw new Error(memberValidationMessage);
  }

  const splitValidationMessage = getSplitForSettlementValidationMessage({
    classificationType: input.classificationType,
    splitForSettlement: input.splitForSettlement,
    activeMemberCount: input.activeMemberCount,
    writeMode: "interactive",
  });

  if (splitValidationMessage) {
    throw new Error(splitValidationMessage);
  }
}

export function normalizeCurrencyCode(value: string) {
  const normalized = value.trim().toUpperCase();

  if (!/^[A-Z]{3}$/.test(normalized)) {
    throw new Error("Currency must be a 3-letter code.");
  }

  return normalized;
}

export function assertMonthRange(startMonth: string, endMonth: string) {
  if (startMonth > endMonth) {
    throw new Error("Start month must be before or equal to end month.");
  }
}
