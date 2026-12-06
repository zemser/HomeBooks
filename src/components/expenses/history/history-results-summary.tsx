import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { StatusBanner } from "@/components/ui/status-banner";
import { formatYearMonthLabel } from "@/lib/dates/months";

function SummaryStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse gap-0.5">
      <dd className="text-2xl font-semibold tracking-[-0.025em] tabular-nums-lining text-primary">
        {value}
      </dd>
      <dt className="text-sm text-muted">{label}</dt>
    </div>
  );
}

export function HistoryResultsSummary({
  scopeLabel,
  totalCount,
  filteredCount,
  manualEntryCount,
  reviewCount,
}: {
  scopeLabel: string;
  totalCount: number;
  filteredCount: number;
  manualEntryCount: number;
  reviewCount: number;
}) {
  return (
    <Card as="article">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-4">
        <SummaryStat value={totalCount} label={`In ${scopeLabel}`} />
        <SummaryStat value={filteredCount} label="Matching rows" />
        <SummaryStat value={manualEntryCount} label="Cash and one-off entries" />
        <SummaryStat value={reviewCount} label="Still need review" />
      </dl>
    </Card>
  );
}

export function HistoryReviewNotice({
  reviewCount,
  totalCount,
  scopeLabel,
  reviewHref,
  reportsHref,
}: {
  reviewCount: number;
  totalCount: number;
  scopeLabel: string;
  reviewHref: string;
  reportsHref: string;
}) {
  if (reviewCount > 0) {
    return (
      <StatusBanner
        tone="warning"
        role="group"
        aria-label="Review status"
        action={
          <ButtonLink size="sm" variant="secondary" href={reviewHref}>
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
        <ButtonLink href={reportsHref}>Open reports</ButtonLink>
      </Card>
    );
  }

  return null;
}

export function HistoryStatusMessages({
  error,
  message,
  savedEntryMonth,
}: {
  error: string | null;
  message: string | null;
  savedEntryMonth: string | null;
}) {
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
                href={`/reports?month=${savedEntryMonth}&mode=payment_date`}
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
