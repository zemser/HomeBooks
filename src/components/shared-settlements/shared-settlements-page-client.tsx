"use client";

import Big from "big.js";
import { Users } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MoneyAmount } from "@/components/ui/money-amount";
import { StatusBanner } from "@/components/ui/status-banner";
import { formatMoneyDisplay } from "@/features/expenses/presentation";
import type {
  ReopenSettlement,
  SharedSettlementItem,
  SharedSettlementsPageData,
} from "@/features/shared-settlements/types";

import { buildDrafts, type SettlementDraft, settlementPayload } from "./settlement-drafts";
import {
  NeedsSplitSetupSection,
  type SettlementStatusFilter,
  TrackedExpensesSection,
  UntrackedSettledSection,
} from "./settlement-sections";

type SharedSettlementsResponse = SharedSettlementsPageData & {
  error?: string;
};

function SettlementSummary({ data }: { data: SharedSettlementsPageData }) {
  const pendingCount = (data.pendingReviewCount ?? 0) + data.needsSplitSetup.length;
  const direction =
    pendingCount > 0 && new Big(data.balanceSummary.amount).eq(0)
      ? "No balance from confirmed splits yet"
      : data.balanceSummary.summaryText;
  const openTrackedCount = data.trackedExpenses.filter(
    (item) => item.splitState?.settlementStatus === "open",
  ).length;

  return (
    <Card>
      <dl className="grid gap-5 sm:grid-cols-3">
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-medium text-muted">Net open balance of confirmed splits</dt>
          <dd>
            <MoneyAmount
              size="xl"
              formatted={formatMoneyDisplay(data.balanceSummary.amount, data.workspaceCurrency)}
            />
          </dd>
        </div>
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-medium text-muted">Current direction</dt>
          <dd className="text-base font-semibold text-primary" dir="auto">{direction}</dd>
        </div>
        <div className="min-w-0 space-y-1">
          <dt className="text-xs font-medium text-muted">Open tracked shared expenses</dt>
          <dd className="text-2xl font-semibold tracking-[-0.025em] text-primary tabular-nums-lining">
            {openTrackedCount}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

export function SharedSettlementsPageClient({
  initialData,
}: {
  initialData: SharedSettlementsPageData;
}) {
  const [data, setData] = useState<SharedSettlementsPageData | null>(initialData);
  const [drafts, setDrafts] = useState<Record<string, SettlementDraft>>(() =>
    buildDrafts(initialData),
  );
  const [statusFilter, setStatusFilter] = useState<SettlementStatusFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const isSubmitting = useRef(false);

  async function loadSettlements() {
    setError(null);

    try {
      const response = await fetch("/api/shared-settlements");
      const payload = (await response.json()) as SharedSettlementsResponse;

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not load shared settlements.");
      }

      setData(payload);
      setDrafts(buildDrafts(payload));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load shared settlements.",
      );
      setData(null);
      setDrafts({});
    }
  }

  const filteredTrackedExpenses = useMemo(() => {
    if (!data) {
      return [];
    }

    if (statusFilter === "all") {
      return data.trackedExpenses;
    }

    return data.trackedExpenses.filter(
      (item) => item.splitState?.settlementStatus === statusFilter,
    );
  }, [data, statusFilter]);

  function handleSave(item: SharedSettlementItem) {
    if (item.splitState?.settlementStatus === "settled" && item.splitRevision) {
      return submitSettlement({ expenseEventId: item.expenseEventId, action: "reopen", splitRevision: item.splitRevision });
    }
    if (!data) {
      return;
    }

    const draft = drafts[item.expenseEventId];

    if (!draft) {
      setError("Split draft is missing.");
      return;
    }

    return submitSettlement(settlementPayload(data, item, draft));
  }

  async function submitSettlement(change: ReturnType<typeof settlementPayload> | ReopenSettlement) {
    if (isSubmitting.current) {
      return;
    }

    isSubmitting.current = true;
    setError(null);
    setMessage(null);
    setSavingItemId(change.expenseEventId);

    try {
      const response = await fetch("/api/shared-settlements", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(change),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!response.ok) {
        if (response.status === 409) await loadSettlements();
        setError(payload.error ?? "Could not save the shared settlement.");
        return;
      }

      await loadSettlements();
      setMessage("action" in change ? "Split reopened." : "Shared settlement saved.");
    } catch {
      setError("Could not save the shared settlement.");
    } finally {
      isSubmitting.current = false;
      setSavingItemId(null);
    }
  }

  const editorListProps = {
    drafts,
    savingItemId,
    onDraftChange: (expenseEventId: string, next: SettlementDraft) =>
      setDrafts((current) => ({
        ...current,
        [expenseEventId]: next,
      })),
    onSave: (item: SharedSettlementItem) => void handleSave(item),
  };

  return (
    <section className="flex flex-col gap-6">
      {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}
      {message ? <StatusBanner tone="positive">{message}</StatusBanner> : null}

      {data && !data.isPairwiseReady && data.activeMembers.length < 2 ? (
        <EmptyState
          icon={<Users />}
          title="No one to split with yet"
          description={`${data.blockingReason ?? ""} Everything else works for one person. Invite someone from settings whenever you want to split expenses.`.trim()}
          actions={
            <ButtonLink href="/settings#members" variant="secondary">
              Open settings
            </ButtonLink>
          }
        />
      ) : null}

      {data && !data.isPairwiseReady && data.activeMembers.length >= 2 ? (
        <StatusBanner
          tone="warning"
          role="note"
          action={
            <ButtonLink href="/settings#members" variant="secondary" size="sm">
              Open settings
            </ButtonLink>
          }
        >
          {data.blockingReason}
        </StatusBanner>
      ) : null}

      {data && data.isPairwiseReady && (data.needsSplitSetup.length > 0 || (data.pendingReviewCount ?? 0) > 0) ? (
        <StatusBanner
          tone="warning"
          role="note"
          title="Settlement is incomplete"
          action={
            <ButtonLink href="/transactions/review?import=all" variant="secondary" size="sm">
              Review transactions
            </ButtonLink>
          }
        >
          <span className="tabular-nums-lining">{data.needsSplitSetup.length}</span> expenses marked Split
          this later need payer or split confirmation, and{" "}
          <span className="tabular-nums-lining">{data.pendingReviewCount ?? 0}</span> imported transactions
          need review.
        </StatusBanner>
      ) : null}

      {data && data.isPairwiseReady ? (
        <>
          <SettlementSummary data={data} />
          <NeedsSplitSetupSection
            {...editorListProps}
            activeMembers={data.activeMembers}
            items={data.needsSplitSetup}
          />
          <UntrackedSettledSection
            items={data.untrackedSettledExpenses}
            savingItemId={savingItemId}
            onReopen={(item) => void submitSettlement({ expenseEventId: item.expenseEventId, action: "reopen", splitRevision: item.splitRevision })}
          />
          <TrackedExpensesSection
            {...editorListProps}
            activeMembers={data.activeMembers}
            items={filteredTrackedExpenses}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
          />
        </>
      ) : null}
    </section>
  );
}
