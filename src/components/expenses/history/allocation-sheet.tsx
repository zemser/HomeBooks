import { AllocationEditor } from "@/components/expenses/allocation-editor";
import { FieldDescription } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import { classificationIsReportable } from "@/features/expenses/constants";

import { TransactionSummary } from "./transaction-summary";
import type { HistoryEditorsState } from "./use-history-editors";

export function AllocationSheet({ editors }: { editors: HistoryEditorsState }) {
  const {
    isAllocationModalOpen,
    setIsAllocationModalOpen,
    selectedTransaction,
    transactionAllocationForm,
    setTransactionAllocationForm,
    isSavingTransactionAllocation,
    saveTransactionAllocation,
  } = editors;
  const classification = selectedTransaction?.classification;
  const isEditable = Boolean(
    classification && classificationIsReportable(classification.classificationType),
  );

  return (
    <Sheet
      open={isAllocationModalOpen}
      onClose={() => setIsAllocationModalOpen(false)}
      size="lg"
      title="Adjust reporting period"
      description="Choose how this transaction should appear in monthly reports."
    >
      {selectedTransaction ? (
        <div className="flex flex-col gap-4">
          <TransactionSummary transaction={selectedTransaction} />
          {!isReportableFxNormalizedSpend(selectedTransaction) ? (
            <FieldDescription>Allocation becomes available after conversion.</FieldDescription>
          ) : !isEditable ? (
            <FieldDescription>
              Save a reportable classification in the review queue before editing this
              transaction&apos;s allocation.
            </FieldDescription>
          ) : (
            <AllocationEditor
              currency={selectedTransaction.workspaceCurrency}
              direction={selectedTransaction.direction}
              form={transactionAllocationForm}
              isSaving={isSavingTransactionAllocation}
              onSave={saveTransactionAllocation}
              setForm={setTransactionAllocationForm}
              sourceDate={selectedTransaction.transactionDate}
              totalAmount={selectedTransaction.normalizedAmount}
            />
          )}
        </div>
      ) : null}
    </Sheet>
  );
}
