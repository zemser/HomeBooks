import type { Dispatch, RefObject, SetStateAction } from "react";

import { ClassificationTypePicker } from "@/components/expenses/classification-type-picker";
import {
  MemberAttributionFields,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { CategoryCombobox } from "@/components/workspaces/category-combobox";
import type { ClassificationType } from "@/features/expenses/constants";
import { formatMerchantRulePreview } from "@/features/expenses/presentation";
import type { ExpenseTransactionItem, WorkspaceMemberOption } from "@/features/expenses/types";

import type { SingleFormState } from "./review-types";

export type ReviewClassificationFieldsProps = {
  selectedTransaction: ExpenseTransactionItem;
  selectedTransactionInQueue: boolean;
  singleForm: SingleFormState;
  setSingleForm: Dispatch<SetStateAction<SingleFormState>>;
  changeSingleClassificationType: (classificationType: ClassificationType) => void;
  categories: string[];
  recentCategories: string[];
  categoryIdForName: (name: string) => string;
  createCategory: (name: string) => Promise<{ id: string; name: string }>;
  members: WorkspaceMemberOption[];
  memberSelectRef: RefObject<HTMLSelectElement | null>;
  merchantCanCreateRule: boolean;
  stopSelectedRule: () => Promise<void>;
  similarVisibleTransactionIds: string[];
  ruleAttributionNote: string | null;
  selectSimilarTransactions: () => void;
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
}: ReviewClassificationFieldsProps) {
  return (
    <div className="stack compact">
      <ClassificationTypePicker
        value={singleForm.classificationType}
        onChange={changeSingleClassificationType}
      />

      {!(["transfer", "ignore"] as Array<ClassificationType | "">).includes(singleForm.classificationType) ? (
        <CategoryCombobox
          key={selectedTransaction.id}
          categories={categories}
          recentCategories={recentCategories}
          suggestedCategory={selectedTransaction.suggestion?.category ?? null}
          value={singleForm.category}
          onChange={(category) => setSingleForm((current) => ({ ...current, category, categoryId: categoryIdForName(category) }))}
          blankLabel="Uncategorized"
          onCreateCategory={async (name) => {
            const created = await createCategory(name);
            setSingleForm((current) => ({ ...current, category: created.name, categoryId: created.id }));
            return created.name;
          }}
        />
      ) : null}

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

      <label className="checkbox-label merchant-rule-toggle">
        <input
          type="checkbox"
          aria-label="Automatically classify future exact merchant matches on all members’ accounts"
          checked={singleForm.createRule && merchantCanCreateRule}
          disabled={!merchantCanCreateRule}
          onChange={(event) =>
            setSingleForm((current) => ({
              ...current,
              createRule: event.target.checked,
            }))
          }
        />
        <span>
          Automatically classify “{selectedTransaction.merchantRaw?.trim() || "this merchant"}” as {singleForm.classificationType ? formatMerchantRulePreview({
            classificationType: singleForm.classificationType,
            category: singleForm.category,
            splitForSettlement: singleForm.splitForSettlement,
          }) : "the selected type"} <kbd>R</kbd>
        </span>
      </label>
      {selectedTransaction.exactRuleExists ? (
        <button className="link-button" type="button" onClick={() => void stopSelectedRule()}>Stop this rule</button>
      ) : null}
      {!selectedTransaction.accountOwnerMemberId ? <p className="status warning">Account owner is unknown or joint. Confirm people for this transaction; automatic attribution is unavailable.</p> : null}
      {singleForm.createRule && merchantCanCreateRule && selectedTransaction.merchantRaw ? (
        <div className="merchant-rule-preview">
          <strong>{selectedTransaction.exactRuleExists ? "Update saved exact-match rule" : "Save a new exact-match rule"}</strong>
          <p>Applies to this exact merchant on all members’ accounts. Who paid follows the account owner. Personal spending and income also belong to the account owner. This transaction can keep a different assignment; later matches do not copy it.</p>
        </div>
      ) : null}
      {similarVisibleTransactionIds.length > 0 && selectedTransactionInQueue ? (
        <label className="checkbox-label merchant-rule-toggle">
          <input
            type="checkbox"
            checked={singleForm.applyToSimilar}
            onChange={(event) =>
              setSingleForm((current) => ({
                ...current,
                applyToSimilar: event.target.checked,
              }))
            }
          />
          <span>
            Also apply to {similarVisibleTransactionIds.length} matching transaction{similarVisibleTransactionIds.length === 1 ? "" : "s"} waiting now
          </span>
        </label>
      ) : null}
      {merchantCanCreateRule && ruleAttributionNote ? (
        <p className="helper-text">{ruleAttributionNote}</p>
      ) : null}
      {!merchantCanCreateRule ? (
        <p className="helper-text">
          {selectedTransaction.merchantRaw?.trim()
            ? "Choose a classification first."
            : "Merchant rule creation requires a merchant value."}
        </p>
      ) : null}
      {similarVisibleTransactionIds.length > 0 && selectedTransactionInQueue && !singleForm.applyToSimilar ? (
        <button className="similar-transactions-action" type="button" onClick={selectSimilarTransactions}>
          <span><strong>{similarVisibleTransactionIds.length} more</strong> transaction{similarVisibleTransactionIds.length === 1 ? "" : "s"} from this merchant</span>
          <span>Mark and classify together →</span>
        </button>
      ) : null}
    </div>
  );
}
