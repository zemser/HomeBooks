import type { Dispatch, SetStateAction } from "react";

import {
  AllocationEditor,
  type AllocationFormState,
} from "@/components/expenses/allocation-editor";
import { FieldDescription } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import type { ExpenseTransactionItem } from "@/features/expenses/types";

import { TransactionSummary } from "./transaction-summary";

export function AllocationSheet({
  open,
  onClose,
  selectedTransaction,
  form,
  setForm,
  isSaving,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  selectedTransaction: ExpenseTransactionItem | null;
  form: AllocationFormState;
  setForm: Dispatch<SetStateAction<AllocationFormState>>;
  isSaving: boolean;
  onSave: () => void;
}) {
  const isEditable = Boolean(
    selectedTransaction?.classification &&
      selectedTransaction.classification.classificationType !== "transfer" &&
      selectedTransaction.classification.classificationType !== "ignore",
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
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
              form={form}
              isSaving={isSaving}
              onSave={onSave}
              setForm={setForm}
              sourceDate={selectedTransaction.transactionDate}
              totalAmount={selectedTransaction.normalizedAmount}
            />
          )}
        </div>
      ) : null}
    </Sheet>
  );
}
