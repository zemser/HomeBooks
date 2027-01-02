import type { Dispatch, SetStateAction } from "react";

import { MonthPicker } from "@/components/dates/month-picker";
import { Button } from "@/components/ui/button";
import { FieldDescription } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { StatusBanner } from "@/components/ui/status-banner";
import type { RecurringPageData } from "@/features/recurring/types";

import {
  AmountVariesField,
  RecurringMoneyFields,
  RuleIdentityFields,
  RuleTitleField,
} from "./recurring-rule-fields";
import type { CreateRuleState } from "./recurring-version-utils";

export function AddRecurringRuleModal({
  open,
  onClose,
  data,
  error,
  createState,
  setCreateState,
  isSaving,
  isMutationPending,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  data: RecurringPageData | null;
  error: string | null;
  createState: CreateRuleState;
  setCreateState: Dispatch<SetStateAction<CreateRuleState>>;
  isSaving: boolean;
  isMutationPending: boolean;
  onSave: () => void;
}) {
  const hasDefinedCategories = (data?.categories.length ?? 0) > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      isOutsideDismissable={false}
      title="Add recurring rule"
      description="Rent, salary, or anything that repeats every month. It will show in reports from the starting month on."
      footer={
        <Button loading={isSaving} disabled={isMutationPending} onClick={onSave}>
          {isSaving ? "Saving..." : "Save rule"}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}
        <RuleTitleField
          value={createState.title}
          onChange={(title) => setCreateState((current) => ({ ...current, title }))}
        />
        <RuleIdentityFields value={createState} onChange={setCreateState} data={data} />
        {!hasDefinedCategories ? (
          <FieldDescription>
            Add categories in settings before assigning one to recurring rules.
          </FieldDescription>
        ) : null}
        <RecurringMoneyFields
          value={createState}
          onChange={setCreateState}
          data={data}
          leading={
            <MonthPicker
              label="Starts"
              density="compact"
              value={createState.effectiveStartMonth}
              onChange={(value) =>
                setCreateState((current) => ({ ...current, effectiveStartMonth: value }))
              }
            />
          }
        />
        <FieldDescription>Included in reports from this month onward.</FieldDescription>
        <AmountVariesField
          value={createState.amountVaries}
          onChange={(amountVaries) => setCreateState((current) => ({ ...current, amountVaries }))}
        />
      </div>
    </Modal>
  );
}
