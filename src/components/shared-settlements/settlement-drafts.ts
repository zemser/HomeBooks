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

export function buildDrafts(data: SharedSettlementsPageData) {
  const memberIds = data.activeMembers.map((member) => member.id);
  const items = [...data.needsSplitSetup, ...data.trackedExpenses];

  return Object.fromEntries(
    items.map((item) => {
      const percentageByMemberId = Object.fromEntries(
        memberIds.map((memberId) => [memberId, "5000"]),
      );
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
      } else if (memberIds.length === 2) {
        const firstShare = item.shareBreakdown[0]?.amount ?? item.totalAmount;
        const secondShare =
          item.shareBreakdown[1]?.amount ??
          (memberIds[1]
            ? Number(item.totalAmount) - Number(firstShare)
            : 0);

        fixedByMemberId[memberIds[0]] = Number(firstShare).toFixed(2);
        if (memberIds[1]) {
          fixedByMemberId[memberIds[1]] = Number(secondShare).toFixed(2);
        }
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
