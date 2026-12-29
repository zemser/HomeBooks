import { ChevronDown } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { FieldDescription } from "@/components/ui/field";
import type { getCurrencyNormalizationDisplayState } from "@/features/currency/display";
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import {
  formatAllocationSummary,
  formatClassificationSummary,
  formatDecisionSourceLabel,
  formatExpenseAmount,
  formatMoneyDisplay,
  type buildTransactionReportTargets,
} from "@/features/expenses/presentation";
import type {
  ExpenseTransactionItem,
  ReviewQueueResponse,
  ReviewQueueSummary,
} from "@/features/expenses/types";

const disclosureClass = "group/disclosure border-t border-default pt-[0.65rem]";
const disclosureSummaryClass =
  "flex cursor-pointer list-none items-center justify-between gap-2 rounded-md py-1 text-sm font-semibold text-primary outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-accent-primary/40 [&::-webkit-details-marker]:hidden";
const metaLabelClass = "text-xs font-semibold text-muted";

function DisclosureSummary({ children }: { children: React.ReactNode }) {
  return (
    <summary className={disclosureSummaryClass}>
      {children}
      <ChevronDown
        className="h-4 w-4 shrink-0 text-muted transition-transform group-open/disclosure:rotate-180"
        aria-hidden="true"
      />
    </summary>
  );
}

function MetaItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <strong className={metaLabelClass}>{label}</strong>
      <p className="text-sm text-primary [overflow-wrap:anywhere]">{children}</p>
    </div>
  );
}

type ReviewTransactionDetailsProps = {
  selectedTransaction: ExpenseTransactionItem;
  selectedTransactionCurrencyState: ReturnType<typeof getCurrencyNormalizationDisplayState> | null;
  selectedQueuePosition: number | null;
  selectedFilteredPosition: number | null;
  pagination: ReviewQueueResponse["pagination"];
  summary: ReviewQueueSummary;
  selectedReportTargets: ReturnType<typeof buildTransactionReportTargets>;
};

export function ReviewTransactionDetails({
  selectedTransaction,
  selectedTransactionCurrencyState,
  selectedQueuePosition,
  selectedFilteredPosition,
  pagination,
  summary,
  selectedReportTargets,
}: ReviewTransactionDetailsProps) {
  return (
    <>
      <details className={disclosureClass}>
        <DisclosureSummary>Transaction details</DisclosureSummary>
        <div className="mt-2.5 flex flex-col items-start gap-2">
          <Badge tone={selectedTransaction.classification ? "neutral" : "warning"}>
            {formatClassificationSummary(selectedTransaction.classification)}
          </Badge>
          {selectedTransaction.classification ? (
            <FieldDescription>
              {formatDecisionSourceLabel(selectedTransaction.classification.decidedBy)}
            </FieldDescription>
          ) : null}
          {selectedQueuePosition ? (
            <FieldDescription>
              Item {selectedFilteredPosition} of {pagination.filteredCount} matching · {summary.queueCount} total left.
            </FieldDescription>
          ) : null}
          <FieldDescription>
            Reporting: {formatAllocationSummary(selectedTransaction.allocation)}
          </FieldDescription>
          {selectedTransactionCurrencyState?.label && selectedTransactionCurrencyState.tone !== "warning" ? (
            <Badge>{selectedTransactionCurrencyState.label}</Badge>
          ) : null}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 review-narrow:grid-cols-1">
          <MetaItem label="Original">
            {formatMoneyDisplay(
              selectedTransaction.originalAmount,
              selectedTransaction.originalCurrency,
              selectedTransaction.direction,
            )}
          </MetaItem>
          <MetaItem label="Workspace amount">
            {isReportableFxNormalizedSpend(selectedTransaction) ? formatExpenseAmount(selectedTransaction) : "Awaiting conversion"}
          </MetaItem>
          <MetaItem label="Account">{selectedTransaction.accountDisplayName}</MetaItem>
          <MetaItem label="Import source">{selectedTransaction.importSourceName ?? "Unknown source"}</MetaItem>
          <MetaItem label="Import file">{selectedTransaction.importOriginalFilename}</MetaItem>
        </div>
        {selectedReportTargets.length > 0 ? (
          <div className="mt-3 flex flex-col gap-2">
            <FieldDescription>
              {selectedReportTargets.length === 1
                ? "This row is ready for the matching report."
                : "This adjusted row lands in multiple report months."}
            </FieldDescription>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {selectedReportTargets.map((target) => (
                <Link
                  className="text-sm font-semibold text-accent-text underline-offset-2 hover:underline"
                  href={target.href}
                  key={target.href}
                >
                  {target.label}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </details>
    </>
  );
}
