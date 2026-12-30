import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";

import { ClassificationTypePicker } from "@/components/expenses/classification-type-picker";
import {
  MemberAttributionFields,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { Button } from "@/components/ui/button";
import { CategoryPicker, type CategoryPickerOption } from "@/components/ui/category-picker";
import { FieldDescription } from "@/components/ui/field";
import { Kbd } from "@/components/ui/kbd";
import { StatusBanner } from "@/components/ui/status-banner";
import type { ClassificationType } from "@/features/expenses/constants";
import { formatMerchantRulePreview } from "@/features/expenses/presentation";
import type { ExpenseTransactionItem, WorkspaceMemberOption } from "@/features/expenses/types";

import { ReviewCheckboxField } from "./review-checkbox";
import type { SingleFormState } from "./review-types";

type ReviewClassificationFieldsProps = {
  selectedTransaction: ExpenseTransactionItem;
  selectedTransactionInQueue: boolean;
  singleForm: SingleFormState;
  setSingleForm: Dispatch<SetStateAction<SingleFormState>>;
  changeSingleClassificationType: (classificationType: ClassificationType) => void;
  categories: string[];
  recentCategories: string[];
  categoryIdForName: (name: string) => string;
  createCategory: (name: string) => Promise<CategoryPickerOption>;
  members: WorkspaceMemberOption[];
  memberSelectRef: RefObject<HTMLSelectElement | null>;
  merchantCanCreateRule: boolean;
  stopSelectedRule: () => Promise<void>;
  similarVisibleTransactionIds: string[];
  ruleAttributionNote: string | null;
  selectSimilarTransactions: () => void;
  spreadControl?: ReactNode;
};

export function ReviewClassificationFields({
  selectedTransaction,
  selectedTransactionInQueue,
  singleForm,
  setSingleForm,
  changeSingleClassificationType,
  categories,
  recentCategories,
  categoryIdForName,
  createCategory,
  members,
  memberSelectRef,
  merchantCanCreateRule,
  stopSelectedRule,
  similarVisibleTransactionIds,
  ruleAttributionNote,
  selectSimilarTransactions,
  spreadControl,
}: ReviewClassificationFieldsProps) {
  return (
    <div className="flex flex-col gap-3">
      <ClassificationTypePicker
        value={singleForm.classificationType}
        onChange={changeSingleClassificationType}
      />

      {!(["transfer", "ignore"] as Array<ClassificationType | "">).includes(singleForm.classificationType) ? (
        <CategoryPicker
          className="review-category-picker"
          key={selectedTransaction.id}
          categories={categories}
          recentCategories={recentCategories}
          suggestedCategory={selectedTransaction.suggestion?.category ?? null}
          value={singleForm.category}
          onChange={(category, categoryId) =>
            setSingleForm((current) => ({
              ...current,
              category,
              categoryId: categoryId ?? categoryIdForName(category),
            }))
          }
          blankLabel="Uncategorized"
          onCreateCategory={createCategory}
        />
      ) : null}
      {spreadControl}

      {singleForm.classificationType ? (
        <MemberAttributionFields
          classificationType={singleForm.classificationType}
          value={singleForm}
          members={members}
          accountOwnerMemberId={selectedTransaction.accountOwnerMemberId}
          lockPayerToAccount={Boolean(selectedTransaction.accountOwnerMemberId)}
          onChange={(next) => setSingleForm((current) => ({ ...current, ...next }))}
          personalOwnerSelectRef={memberSelectRef}
        />
      ) : null}
      <SplitForSettlementField
        classificationType={singleForm.classificationType}
        value={singleForm.splitForSettlement}
        canSplit={members.length >= 2}
        onChange={(splitForSettlement) =>
          setSingleForm((current) => ({ ...current, splitForSettlement }))
        }
      />

      <ReviewCheckboxField
        aria-label="Automatically classify future exact merchant matches on all members’ accounts"
        checked={singleForm.createRule && merchantCanCreateRule}
        disabled={!merchantCanCreateRule}
        onChange={(event) =>
          setSingleForm((current) => ({ ...current, createRule: event.target.checked }))
        }
      >
        Automatically classify “{selectedTransaction.merchantRaw?.trim() || "this merchant"}” as {singleForm.classificationType ? formatMerchantRulePreview({
          classificationType: singleForm.classificationType,
          category: singleForm.category,
          splitForSettlement: singleForm.splitForSettlement,
        }) : "the selected type"} <Kbd>R</Kbd>
      </ReviewCheckboxField>
      {selectedTransaction.exactRuleExists ? (
        <Button variant="ghost" size="sm" className="w-fit text-accent-text" onClick={() => void stopSelectedRule()}>
          Stop this rule
        </Button>
      ) : null}
      {!selectedTransaction.accountOwnerMemberId ? <StatusBanner tone="warning" role="note">Account owner is unknown or joint. Confirm people for this transaction; automatic attribution is unavailable.</StatusBanner> : null}
      {singleForm.createRule && merchantCanCreateRule && selectedTransaction.merchantRaw ? (
        <div className="grid gap-1.5 rounded-e-xl border-s-[3px] border-accent-primary bg-accent-soft/60 p-3.5">
          <strong className="text-sm font-semibold text-primary">{selectedTransaction.exactRuleExists ? "Update saved exact-match rule" : "Save a new exact-match rule"}</strong>
          <p className="text-sm text-muted">Applies to this exact merchant on all members’ accounts. Who paid follows the account owner. Personal spending and income also belong to the account owner. This transaction can keep a different assignment; later matches do not copy it.</p>
        </div>
      ) : null}
      {similarVisibleTransactionIds.length > 0 && selectedTransactionInQueue ? (
        <ReviewCheckboxField
          checked={singleForm.applyToSimilar}
          onChange={(event) =>
            setSingleForm((current) => ({ ...current, applyToSimilar: event.target.checked }))
          }
        >
          Also apply to {similarVisibleTransactionIds.length} matching transaction{similarVisibleTransactionIds.length === 1 ? "" : "s"} waiting now
        </ReviewCheckboxField>
      ) : null}
      {merchantCanCreateRule && ruleAttributionNote ? (
        <FieldDescription>{ruleAttributionNote}</FieldDescription>
      ) : null}
      {!merchantCanCreateRule ? (
        <FieldDescription>
          {selectedTransaction.merchantRaw?.trim()
            ? "Choose a classification first."
            : "Merchant rule creation requires a merchant value."}
        </FieldDescription>
      ) : null}
      {similarVisibleTransactionIds.length > 0 && selectedTransactionInQueue && !singleForm.applyToSimilar ? (
        <button
          className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl border border-default bg-subtle p-3.5 text-start text-sm text-primary outline-none transition-colors hover:border-strong focus-visible:ring-2 focus-visible:ring-accent-primary/40 review-narrow:grid"
          type="button"
          onClick={selectSimilarTransactions}
        >
          <span><strong className="font-semibold">{similarVisibleTransactionIds.length} more</strong> transaction{similarVisibleTransactionIds.length === 1 ? "" : "s"} from this merchant</span>
          <span className="font-semibold text-accent-text">Mark and classify together →</span>
        </button>
      ) : null}
    </div>
  );
}
