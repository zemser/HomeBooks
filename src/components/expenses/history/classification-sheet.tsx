import { ClassificationTypePicker } from "@/components/expenses/classification-type-picker";
import {
  MemberAttributionFields,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { Button } from "@/components/ui/button";
import { CategoryPicker } from "@/components/ui/category-picker";
import { Sheet } from "@/components/ui/sheet";
import { classificationIsReportable } from "@/features/expenses/constants";

import { TransactionSummary } from "./transaction-summary";
import type { HistoryEditorsState } from "./use-history-editors";
import type { HistoryQueryState } from "./use-history-query";

export function ClassificationSheet({
  query,
  editors,
}: {
  query: HistoryQueryState;
  editors: HistoryEditorsState;
}) {
  const { members, categoryCatalog } = query;
  const {
    isClassificationModalOpen,
    setIsClassificationModalOpen,
    selectedTransaction,
    classificationForm,
    setClassificationForm,
    changeClassificationType,
    saveClassification,
  } = editors;

  return (
    <Sheet
      open={isClassificationModalOpen}
      onClose={() => setIsClassificationModalOpen(false)}
      size="lg"
      title={selectedTransaction?.classification ? "Edit classification" : "Classify transaction"}
      description="Update how this transaction should be treated in reports."
      footer={
        selectedTransaction ? <Button onClick={saveClassification}>Save classification</Button> : null
      }
    >
      {selectedTransaction ? (
        <div className="flex flex-col gap-4">
          <TransactionSummary transaction={selectedTransaction} />

          <ClassificationTypePicker
            value={classificationForm.classificationType}
            onChange={changeClassificationType}
          />

          {classificationIsReportable(classificationForm.classificationType) ? (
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
