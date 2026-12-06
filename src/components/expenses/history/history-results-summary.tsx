import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { StatusBanner } from "@/components/ui/status-banner";
import {
  historyMonthIsUnscoped,
  isHistoryAccountAll,
  shouldShowHistoryManuals,
} from "@/features/expenses/history-query";
import { formatYearMonthLabel } from "@/lib/dates/months";

import { historyScopeLabel } from "./history-scope";
import type { HistoryEditorsState } from "./use-history-editors";
import type { HistoryQueryState } from "./use-history-query";

function historyReportsHref(monthFilter: string) {
  return historyMonthIsUnscoped(monthFilter)
    ? "/reports"
    : `/reports?month=${monthFilter}&mode=payment_date`;
}

function historyReviewHref(monthFilter: string, accountFilter: string) {
  const params = new URLSearchParams();
  if (!historyMonthIsUnscoped(monthFilter)) params.set("month", monthFilter);
  if (!isHistoryAccountAll(accountFilter)) params.set("account", accountFilter);
  const search = params.toString();
  return search ? `/transactions/review?${search}` : "/transactions/review";
}

function SummaryStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-2xl font-semibold tracking-[-0.025em] tabular-nums-lining text-primary">
        {value}
      </dd>
    </div>
  );
}

export function HistoryResultsSummary({ query }: { query: HistoryQueryState }) {
  const { scope, pagination, oneTimeManualEntries } = query;
  const manualEntryCount = shouldShowHistoryManuals({ month: scope.month })
    ? oneTimeManualEntries.length
    : 0;

  return (
    <Card as="article">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-4">
        <SummaryStat value={scope.totalCount} label={`In ${historyScopeLabel(scope.month)}`} />
        <SummaryStat value={pagination.filteredCount} label="Matching rows" />
        <SummaryStat value={manualEntryCount} label="Cash and one-off entries" />
        <SummaryStat value={scope.pendingCount} label="Still need review" />
      </dl>
    </Card>
  );
}

export function HistoryReviewNotice({ query }: { query: HistoryQueryState }) {
  const { scope, monthFilter, accountFilter } = query;
  const reviewCount = scope.pendingCount;
  const totalCount = scope.totalCount;
  const scopeLabel = historyScopeLabel(scope.month);

  if (reviewCount > 0) {
    return (
      <StatusBanner
        tone="warning"
        role="group"
        aria-label="Review status"
        action={
          <ButtonLink size="sm" variant="secondary" href={historyReviewHref(monthFilter, accountFilter)}>
            Review {reviewCount} left
          </ButtonLink>
        }
      >
        {reviewCount} imported transaction{reviewCount === 1 ? "" : "s"} in {scopeLabel} still
        need review.
      </StatusBanner>
    );
  }

  if (totalCount > 0) {
    return (
      <Card as="section" aria-label="Review status" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <Badge tone="positive" icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}>
            This scope is reviewed
          </Badge>
          <CardTitle as="h3">Imported rows in {scopeLabel} no longer need review.</CardTitle>
          <CardDescription>Open reports for this month, or keep browsing History.</CardDescription>
        </div>
        <ButtonLink href={historyReportsHref(monthFilter)}>Open reports</ButtonLink>
      </Card>
    );
  }

  return null;
}

export function HistoryStatusMessages({
  query,
  editors,
}: {
  query: HistoryQueryState;
  editors: HistoryEditorsState;
}) {
  const { message, savedEntryMonth, isManualEntryModalOpen } = editors;
  const error = isManualEntryModalOpen ? null : query.error;

  return (
    <>
      {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}
      {message ? (
        <StatusBanner
          tone="positive"
          role="group"
          aria-label="Saved"
          action={
            savedEntryMonth ? (
              <Link
                className="rounded-sm font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
                href={historyReportsHref(savedEntryMonth)}
              >
                Open {formatYearMonthLabel(savedEntryMonth)} report
              </Link>
            ) : undefined
          }
        >
          <span role="status">{message}</span>
        </StatusBanner>
      ) : null}
    </>
  );
}
