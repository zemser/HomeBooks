import Link from "next/link";

import { ClassificationTypePicker } from "@/components/expenses/classification-type-picker";
import {
  MemberAttributionFields,
  SplitForSettlementField,
  type MemberAttributionFormValue,
} from "@/components/expenses/member-attribution-fields";
import { CategoryPicker, type CategoryPickerOption } from "@/components/ui/category-picker";
import { FieldDescription } from "@/components/ui/field";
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
  onCategoryChange: (category: string, categoryId: string | null) => void;
  onCreateCategory: (name: string) => Promise<CategoryPickerOption>;
  onAttributionChange: (next: MemberAttributionFormValue) => void;
  onSplitChange: (splitForSettlement: boolean) => void;
}) {
  return (
    <div className="review-batch-fields flex flex-col gap-4">
      <ClassificationTypePicker
        value={form.classificationType}
        onChange={onTypeChange}
        legend="Apply which treatment?"
      />
      {!(["transfer", "ignore"] as Array<ClassificationType | "">).includes(form.classificationType) ? (
        <CategoryPicker
          className="review-category-picker"
          key={formGeneration}
          categories={categories}
          recentCategories={recentCategories}
          value={form.category}
          onChange={onCategoryChange}
          blankLabel="Keep uncategorized"
          onCreateCategory={onCreateCategory}
        />
      ) : null}
      {!(["income", "transfer", "ignore"] as Array<ClassificationType | "">).includes(form.classificationType) ? (
        <FieldDescription>To spread a bill over several months, review it on its own.</FieldDescription>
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
        <FieldDescription>
          Add categories in <Link className="font-medium text-accent-text underline-offset-2 hover:underline" href="/settings">settings</Link> before assigning one here.
        </FieldDescription>
      ) : null}
    </div>
  );
}
