import Big from "big.js";

import type {
  SharedSettlementItem,
  SharedSettlementsPageData,
  SharedSplitMode,
} from "@/features/shared-settlements/types";

export type SettlementDraft = {
  payerMemberId: string;
  splitMode: SharedSplitMode;
  settlementStatus: "open" | "settled" | "ignored";
  percentageByMemberId: Record<string, string>;
  fixedByMemberId: Record<string, string>;
};

const TOTAL_BASIS_POINTS = 10_000;

function evenBasisPointsByMemberId(memberIds: string[]) {
  const evenShare = Math.floor(TOTAL_BASIS_POINTS / Math.max(memberIds.length, 1));
  const remainder = TOTAL_BASIS_POINTS - evenShare * memberIds.length;

  return Object.fromEntries(
    memberIds.map((memberId, index) => [
      memberId,
      String(index === 0 ? evenShare + remainder : evenShare),
    ]),
  );
}

export function buildDrafts(data: SharedSettlementsPageData) {
  const memberIds = data.activeMembers.map((member) => member.id);
  const items = [...data.needsSplitSetup, ...data.trackedExpenses];

  return Object.fromEntries(
    items.map((item) => {
      const percentageByMemberId = evenBasisPointsByMemberId(memberIds);
      const fixedByMemberId = Object.fromEntries(
        memberIds.map((memberId) => [memberId, "0.00"]),
      );

      if (item.splitState?.splitMode === "percentage") {
        for (const share of item.splitState.splitDefinition.shares) {
          percentageByMemberId[share.memberId] = String(share.percentageBps);
        }
      }

      if (item.splitState?.splitMode === "fixed") {
        for (const share of item.splitState.splitDefinition.shares) {
          fixedByMemberId[share.memberId] = share.amount;
        }
      } else if (item.shareBreakdown.length > 0) {
        for (const share of item.shareBreakdown) {
          fixedByMemberId[share.memberId] = new Big(share.amount).toFixed(2);
        }
      } else if (memberIds[0]) {
        fixedByMemberId[memberIds[0]] = new Big(item.totalAmount).toFixed(2);
      }

      return [
        item.expenseEventId,
        {
          payerMemberId: item.payerMemberId ?? memberIds[0] ?? "",
          splitMode: item.splitState?.splitMode ?? "equal",
          settlementStatus: item.splitState?.settlementStatus ?? "open",
          percentageByMemberId,
          fixedByMemberId,
        } satisfies SettlementDraft,
      ];
    }),
  );
}

function defaultEqualParticipants(data: SharedSettlementsPageData) {
  return data.activeMembers.map((member) => member.id) as [string, string];
}

export function settlementPayload(
  data: SharedSettlementsPageData,
  item: SharedSettlementItem,
  draft: SettlementDraft,
) {
  const expense = {
    expenseEventId: item.expenseEventId,
    observed: {
      totalAmount: item.totalAmount,
      workspaceCurrency: item.workspaceCurrency,
      payerMemberId: item.payerMemberId,
      splitRevision: item.splitRevision,
    },
  };
  const participants = defaultEqualParticipants(data);

  if (draft.splitMode === "equal") {
    return {
      ...expense,
      payerMemberId: draft.payerMemberId,
      splitMode: "equal" as const,
      splitDefinition: {
        participants,
      },
      settlementStatus: draft.settlementStatus,
    };
  }

  if (draft.splitMode === "percentage") {
    return {
      ...expense,
      payerMemberId: draft.payerMemberId,
      splitMode: "percentage" as const,
      splitDefinition: {
        shares: participants.map((memberId) => ({
          memberId,
          percentageBps: Number(draft.percentageByMemberId[memberId] ?? "0"),
        })) as [
          { memberId: string; percentageBps: number },
          { memberId: string; percentageBps: number },
        ],
      },
      settlementStatus: draft.settlementStatus,
    };
  }

  return {
    ...expense,
    payerMemberId: draft.payerMemberId,
    splitMode: "fixed" as const,
    splitDefinition: {
      shares: participants.map((memberId) => ({
        memberId,
        amount: draft.fixedByMemberId[memberId] ?? "0",
      })) as [
        { memberId: string; amount: string },
        { memberId: string; amount: string },
      ],
    },
    settlementStatus: draft.settlementStatus,
  };
}
