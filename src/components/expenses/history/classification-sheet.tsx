import type { Dispatch, SetStateAction } from "react";

import { ClassificationTypePicker } from "@/components/expenses/classification-type-picker";
import {
  MemberAttributionFields,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { Button } from "@/components/ui/button";
import { CategoryPicker } from "@/components/ui/category-picker";
import { Sheet } from "@/components/ui/sheet";
import { type ClassificationType } from "@/features/expenses/constants";
import type {
  ExpenseTransactionItem,
  WorkspaceMemberOption,
} from "@/features/expenses/types";
import type { WorkspaceCategoryItem } from "@/features/workspaces/types";

import type { ClassificationFormState } from "./history-form-state";
import { TransactionSummary } from "./transaction-summary";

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
    <Sheet
      open={open}
      onClose={onClose}
      size="lg"
      title={selectedTransaction?.classification ? "Edit classification" : "Classify transaction"}
      description="Update how this transaction should be treated in reports."
      footer={
        selectedTransaction ? <Button onClick={onSave}>Save classification</Button> : null
      }
    >
      {selectedTransaction ? (
        <div className="flex flex-col gap-4">
          <TransactionSummary transaction={selectedTransaction} />

          <ClassificationTypePicker
            value={classificationForm.classificationType}
            onChange={changeClassificationType}
          />

          {!(["transfer", "ignore"] as Array<ClassificationType | "">).includes(
            classificationForm.classificationType,
          ) ? (
            <CategoryPicker
              label="Category"
              categories={categoryCatalog}
              value={classificationForm.category}
              blankLabel="Uncategorized"
              onChange={(category, categoryId) =>
                setClassificationForm((current) => ({
                  ...current,
                  category,
                  categoryId: categoryId ?? "",
                }))
              }
            />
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
        </div>
      ) : null}
    </Sheet>
  );
}
