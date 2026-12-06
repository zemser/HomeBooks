import type { Dispatch, SetStateAction } from "react";

import { ClassificationTypePicker } from "@/components/expenses/classification-type-picker";
import {
  MemberAttributionFields,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { Modal } from "@/components/shared/modal";
import { CategorySelect } from "@/components/workspaces/category-select";
import { type ClassificationType } from "@/features/expenses/constants";
import {
  formatExpenseAmount,
  getTransactionMerchant,
} from "@/features/expenses/presentation";
import type {
  ExpenseTransactionItem,
  WorkspaceMemberOption,
} from "@/features/expenses/types";
import type { WorkspaceCategoryItem } from "@/features/workspaces/types";

import type { ClassificationFormState } from "./history-form-state";

export function ClassificationSheet({
  open,
  onClose,
  selectedTransaction,
  classificationForm,
  setClassificationForm,
  changeClassificationType,
  categoryCatalog,
  members,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  selectedTransaction: ExpenseTransactionItem | null;
  classificationForm: ClassificationFormState;
  setClassificationForm: Dispatch<SetStateAction<ClassificationFormState>>;
  changeClassificationType: (classificationType: ClassificationType) => void;
  categoryCatalog: WorkspaceCategoryItem[];
  members: WorkspaceMemberOption[];
  onSave: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="wide"
      title={selectedTransaction?.classification ? "Edit classification" : "Classify transaction"}
      description="Update how this transaction should be treated in reports."
    >
      {selectedTransaction ? (
        <div className="stack compact">
          <div className="transaction-modal-summary">
            <strong>{getTransactionMerchant(selectedTransaction)}</strong>
            <span className="table-note">
              {selectedTransaction.transactionDate} · {formatExpenseAmount(selectedTransaction)}
            </span>
          </div>

          <ClassificationTypePicker
            value={classificationForm.classificationType}
            onChange={changeClassificationType}
          />

          {!(["transfer", "ignore"] as Array<ClassificationType | "">).includes(
            classificationForm.classificationType,
          ) ? (
            <label className="field">
              <span>Category</span>
              <CategorySelect
                categories={categoryCatalog}
                categoryId={classificationForm.categoryId}
                categoryName={classificationForm.category}
                onChange={(categoryId, category) =>
                  setClassificationForm((current) => ({ ...current, category, categoryId }))
                }
                blankLabel="Uncategorized"
              />
            </label>
          ) : null}

          {classificationForm.classificationType ? (
            <MemberAttributionFields
              classificationType={classificationForm.classificationType}
              value={classificationForm}
              members={members}
              accountOwnerMemberId={selectedTransaction.accountOwnerMemberId}
              lockPayerToAccount={Boolean(selectedTransaction.accountOwnerMemberId)}
              onChange={(next) =>
                setClassificationForm((current) => ({ ...current, ...next }))
              }
            />
          ) : null}
          <SplitForSettlementField
            classificationType={classificationForm.classificationType}
            value={classificationForm.splitForSettlement}
            canSplit={members.length >= 2}
            onChange={(splitForSettlement) =>
              setClassificationForm((current) => ({ ...current, splitForSettlement }))
            }
          />

          <div className="action-row">
            <button
              className="button"
              type="button"
              onClick={onSave}
            >
              Save classification
            </button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
