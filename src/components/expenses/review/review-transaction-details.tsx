import Link from "next/link";
import type { Dispatch, SetStateAction } from "react";

import { AllocationEditor, type AllocationFormState } from "@/components/expenses/allocation-editor";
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

export type ReviewTransactionDetailsProps = {
  selectedTransaction: ExpenseTransactionItem;
  selectedTransactionCurrencyState: ReturnType<typeof getCurrencyNormalizationDisplayState> | null;
  selectedQueuePosition: number | null;
  selectedFilteredPosition: number | null;
  pagination: ReviewQueueResponse["pagination"];
  summary: ReviewQueueSummary;
  selectedReportTargets: ReturnType<typeof buildTransactionReportTargets>;
  allocationEditable: boolean | null | undefined;
  allocationForm: AllocationFormState;
  setAllocationForm: Dispatch<SetStateAction<AllocationFormState>>;
  isSavingAllocation: boolean;
  startSavingAllocation: (callback: () => void) => void;
  submitAllocationUpdate: () => Promise<void>;
};

export function ReviewTransactionDetails({
  selectedTransaction,
  selectedTransactionCurrencyState,
  selectedQueuePosition,
  selectedFilteredPosition,
  pagination,
  summary,
  selectedReportTargets,
  allocationEditable,
  allocationForm,
  setAllocationForm,
  isSavingAllocation,
  startSavingAllocation,
  submitAllocationUpdate,
}: ReviewTransactionDetailsProps) {
  return (
    <>
      <details className="disclosure">
        <summary>Transaction details</summary>
        <div className="stack compact">
          <span
            className={`badge ${selectedTransaction.classification ? "badge-neutral" : "badge-warning"}`}
          >
            {formatClassificationSummary(selectedTransaction.classification)}
          </span>
          {selectedTransaction.classification ? (
            <p className="table-note">
              {formatDecisionSourceLabel(selectedTransaction.classification.decidedBy)}
            </p>
          ) : null}
          {selectedQueuePosition ? (
            <p className="table-note">
              Item {selectedFilteredPosition} of {pagination.filteredCount} matching · {summary.queueCount} total left.
            </p>
          ) : null}
          <p className="table-note">
            Reporting: {formatAllocationSummary(selectedTransaction.allocation)}
          </p>
          {selectedTransactionCurrencyState?.label && selectedTransactionCurrencyState.tone !== "warning" ? (
            <span className="badge badge-neutral">{selectedTransactionCurrencyState.label}</span>
          ) : null}
        </div>
        <div className="meta-grid">
          <div>
            <strong>Original</strong>
            <p>
              {formatMoneyDisplay(
                selectedTransaction.originalAmount,
                selectedTransaction.originalCurrency,
                selectedTransaction.direction,
              )}
            </p>
          </div>
          <div>
            <strong>Workspace amount</strong>
            <p>
              {isReportableFxNormalizedSpend(selectedTransaction) ? formatExpenseAmount(selectedTransaction) : "Awaiting conversion"}
            </p>
          </div>
          <div>
            <strong>Account</strong>
            <p>{selectedTransaction.accountDisplayName}</p>
          </div>
          <div>
            <strong>Import source</strong>
            <p>{selectedTransaction.importSourceName ?? "Unknown source"}</p>
          </div>
          <div>
            <strong>Import file</strong>
            <p>{selectedTransaction.importOriginalFilename}</p>
          </div>
        </div>
        {selectedReportTargets.length > 0 ? (
          <div className="stack compact">
            <p className="helper-text">
              {selectedReportTargets.length === 1
                ? "This row is ready for the matching report."
                : "This adjusted row lands in multiple report months."}
            </p>
            <div className="action-row">
              {selectedReportTargets.map((target) => (
                <Link className="link-button" href={target.href} key={target.href}>
                  {target.label}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </details>

      <details className="disclosure">
        <summary>Report month allocation</summary>
        <div className="stack compact">
          <p className="muted-text">
            Allocation controls which report month or months receive this expense. The
            original payment date stays unchanged.
          </p>

          {!isReportableFxNormalizedSpend(selectedTransaction) ? (
            <p className="helper-text">Allocation becomes available after conversion.</p>
          ) : !allocationEditable ? (
            <p className="helper-text">
              Save a reportable classification first to enable allocation editing.
            </p>
          ) : (
            <AllocationEditor
              currency={selectedTransaction.workspaceCurrency}
              direction={selectedTransaction.direction}
              form={allocationForm}
              isSaving={isSavingAllocation}
              onSave={() => startSavingAllocation(() => void submitAllocationUpdate())}
              setForm={setAllocationForm}
              sourceDate={selectedTransaction.transactionDate}
              totalAmount={selectedTransaction.normalizedAmount}
            />
          )}
        </div>
      </details>
    </>
  );
}
