import Link from "next/link";

import { ClassificationTypePicker } from "@/components/expenses/classification-type-picker";
import {
  MemberAttributionFields,
  SplitForSettlementField,
  type MemberAttributionFormValue,
} from "@/components/expenses/member-attribution-fields";
import { CategoryCombobox } from "@/components/workspaces/category-combobox";
import type { ClassificationType } from "@/features/expenses/constants";
import type { WorkspaceMemberOption } from "@/features/expenses/types";

import type { BulkFormState } from "./review-types";

export function BulkClassificationFields({
  form,
  formGeneration,
  categories,
  recentCategories,
  members,
  accountOwnerMemberId,
  lockPayerToAccount,
  hasDefinedCategories,
  onTypeChange,
  onCategoryChange,
  onCreateCategory,
  onAttributionChange,
  onSplitChange,
}: {
  form: BulkFormState;
  formGeneration: number;
  categories: string[];
  recentCategories: string[];
  members: WorkspaceMemberOption[];
  accountOwnerMemberId: string | null;
  lockPayerToAccount: boolean;
  hasDefinedCategories: boolean;
  onTypeChange: (classificationType: ClassificationType) => void;
  onCategoryChange: (category: string) => void;
  onCreateCategory: (name: string) => Promise<string>;
  onAttributionChange: (next: MemberAttributionFormValue) => void;
  onSplitChange: (splitForSettlement: boolean) => void;
}) {
  return (
    <div className="stack review-batch-fields">
      <ClassificationTypePicker
        value={form.classificationType}
        onChange={onTypeChange}
        legend="Apply which treatment?"
      />
      {!(["transfer", "ignore"] as Array<ClassificationType | "">).includes(form.classificationType) ? (
        <CategoryCombobox
          key={formGeneration}
          categories={categories}
          recentCategories={recentCategories}
          value={form.category}
          onChange={onCategoryChange}
          blankLabel="Keep uncategorized"
          onCreateCategory={onCreateCategory}
        />
      ) : null}
      {form.classificationType ? (
        <MemberAttributionFields
          classificationType={form.classificationType}
          value={form}
          members={members}
          accountOwnerMemberId={accountOwnerMemberId}
          lockPayerToAccount={lockPayerToAccount}
          onChange={onAttributionChange}
        />
      ) : null}
      <SplitForSettlementField
        classificationType={form.classificationType}
        value={form.splitForSettlement}
        canSplit={members.length >= 2}
        onChange={onSplitChange}
      />
      {!hasDefinedCategories ? (
        <p className="helper-text">
          Add categories in <Link href="/settings">settings</Link> before assigning one here.
        </p>
      ) : null}
    </div>
  );
}
