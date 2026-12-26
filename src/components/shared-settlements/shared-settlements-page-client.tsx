"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";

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
  const [isLoading, setIsLoading] = useState(false);
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();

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
    } finally {
      setIsLoading(false);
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

  async function handleSave(item: SharedSettlementItem) {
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
    setError(null);
    setMessage(null);
    setSavingItemId(change.expenseEventId);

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

    setSavingItemId(null);

    if (!response.ok) {
      if (response.status === 409) await loadSettlements();
      setError(payload.error ?? "Could not save the shared settlement.");
      return;
    }

    await loadSettlements();
    setMessage("action" in change ? "Split reopened." : "Shared settlement saved.");
  }

  const editorListProps = {
    drafts,
    savingItemId,
    isSaving,
    onDraftChange: (expenseEventId: string, next: SettlementDraft) =>
      setDrafts((current) => ({
        ...current,
        [expenseEventId]: next,
      })),
    onSave: (item: SharedSettlementItem) =>
      startSaving(() => {
        void handleSave(item);
      }),
  };

  return (
    <section className="stack">
      {isLoading ? <p className="status">Loading shared settlements...</p> : null}
      {error ? <p className="status error">{error}</p> : null}
      {message ? <p className="status">{message}</p> : null}

      {data && !data.isPairwiseReady ? (
        <article className="card">
          <p className="status warning">
            {data.blockingReason} Shared settlements are optional. Open{" "}
            <Link className="link-button" href="/settings">
              settings
            </Link>{" "}
            to add another person later.
          </p>
        </article>
      ) : null}

      {data && data.isPairwiseReady && (data.needsSplitSetup.length > 0 || (data.pendingReviewCount ?? 0) > 0) ? (
        <p className="status warning">Settlement is incomplete: {data.needsSplitSetup.length} expenses marked Split this later need payer or split confirmation, and {data.pendingReviewCount ?? 0} imported transactions need review. <Link href="/transactions/review?import=all">Review transactions</Link></p>
      ) : null}
      {data && data.isPairwiseReady ? (
        <article className="card">
          <div className="summary-strip">
            <div>
              <strong>
                {formatMoneyDisplay(data.balanceSummary.amount, data.workspaceCurrency)}
              </strong>
              <span>Net open balance of confirmed splits</span>
            </div>
            <div>
              <strong>{(data.pendingReviewCount ?? 0) + data.needsSplitSetup.length > 0 && Number(data.balanceSummary.amount) === 0 ? "No balance from confirmed splits yet" : data.balanceSummary.summaryText}</strong>
              <span>Current direction</span>
            </div>
            <div>
              <strong>{data.trackedExpenses.filter((item) => item.splitState?.settlementStatus === "open").length}</strong>
              <span>Open tracked shared expenses</span>
            </div>
          </div>
        </article>
      ) : null}

      {data && data.isPairwiseReady ? (
        <>
          <NeedsSplitSetupSection {...editorListProps} data={data} />
          <UntrackedSettledSection
            items={data.untrackedSettledExpenses}
            savingItemId={savingItemId}
            onReopen={(item) => void submitSettlement({ expenseEventId: item.expenseEventId, action: "reopen", splitRevision: item.splitRevision })}
          />
          <TrackedExpensesSection
            {...editorListProps}
            data={data}
            items={filteredTrackedExpenses}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
          />
        </>
      ) : null}
    </section>
  );
}
