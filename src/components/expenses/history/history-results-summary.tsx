import Link from "next/link";

import { formatYearMonthLabel } from "@/lib/dates/months";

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
    <article className="card">
      <div className="summary-strip">
        <div>
          <strong>{totalCount}</strong>
          <span>In {scopeLabel}</span>
        </div>
        <div>
          <strong>{filteredCount}</strong>
          <span>Matching rows</span>
        </div>
        <div>
          <strong>{manualEntryCount}</strong>
          <span>Cash and one-off entries</span>
        </div>
        <div>
          <strong>{reviewCount}</strong>
          <span>Still need review</span>
        </div>
      </div>
    </article>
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
      <p className="status warning">
        {reviewCount} imported transaction{reviewCount === 1 ? "" : "s"} in {scopeLabel} still
        need review.{" "}
        <Link href={reviewHref}>
          Review {reviewCount} left
        </Link>
      </p>
    );
  }

  if (totalCount > 0) {
    return (
      <div className="home-focus-card">
        <span className="badge badge-neutral">This scope is reviewed</span>
        <h3>Imported rows in {scopeLabel} no longer need review.</h3>
        <p>Open reports for this month, or keep browsing History.</p>
        <div className="action-row">
          <Link className="button" href={reportsHref}>Open reports</Link>
        </div>
      </div>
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
      {error ? <p className="status error" aria-live="assertive">{error}</p> : null}
      {message ? (
        <p className="status success" aria-live="polite">
          {message}
          {savedEntryMonth ? (
            <>
              {" "}
              <Link href={`/reports?month=${savedEntryMonth}&mode=payment_date`}>
                Open {formatYearMonthLabel(savedEntryMonth)} report
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
    </>
  );
}
