import type { Dispatch, SetStateAction } from "react";

import {
  AllocationEditor,
  type AllocationFormState,
} from "@/components/expenses/allocation-editor";
import { Modal } from "@/components/shared/modal";
import { isReportableFxNormalizedSpend } from "@/features/currency/valuation-status";
import {
  formatExpenseAmount,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import type { ExpenseTransactionItem } from "@/features/expenses/types";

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
    <Modal
      open={open}
      onClose={onClose}
      size="wide"
      title="Adjust reporting period"
      description="Choose how this transaction should appear in monthly reports."
    >
      {selectedTransaction ? (
        <div className="stack compact">
          <div className="transaction-modal-summary">
            <strong>{getTransactionMerchant(selectedTransaction)}</strong>
            <span className="table-note">
              {selectedTransaction.transactionDate} · {formatExpenseAmount(selectedTransaction)}
            </span>
          </div>
          {!isReportableFxNormalizedSpend(selectedTransaction) ? (
            <p className="helper-text">Allocation becomes available after conversion.</p>
          ) : !isEditable ? (
            <p className="helper-text">
              Save a reportable classification in the review queue before editing this
              transaction&apos;s allocation.
            </p>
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
    </Modal>
  );
}
