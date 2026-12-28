import { useId, type ReactNode } from "react";

import {
  MemberAttributionFields,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { CurrencyInput } from "@/components/shared/currency-input";
import { CategoryPicker } from "@/components/ui/category-picker";
import { Switch } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { CLASSIFICATION_TYPES } from "@/features/expenses/constants";
import { classificationsForEventKind } from "@/features/expenses/payer";
import { formatClassificationTypeLabel } from "@/features/expenses/presentation";
import { EVENT_KINDS, type EventKind } from "@/features/recurring/constants";
import type { RecurringPageData } from "@/features/recurring/types";

import { NormalizationModeSelect } from "./normalization-mode-select";
import {
  isForeignCurrency,
  type MoneyFormState,
  type RuleIdentityFormState,
  withClassificationType,
  withCurrency,
  withEventKind,
} from "./recurring-version-utils";

type FormUpdate<T> = (update: (current: T) => T) => void;

export function RuleTitleField({
  value,
  onChange,
}: {
  value: string;
  onChange: (title: string) => void;
}) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>Title</FieldLabel>
      <Input id={id} dir="auto" value={value} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

export function RuleIdentityFields<T extends RuleIdentityFormState>({
  value,
  onChange,
  data,
  warnWhenLeavingShared,
}: {
  value: T;
  onChange: FormUpdate<T>;
  data: RecurringPageData | null;
  warnWhenLeavingShared?: boolean;
}) {
  const id = useId();
  const members = data?.members ?? [];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field>
        <FieldLabel htmlFor={`${id}-kind`}>Kind</FieldLabel>
        <Select
          id={`${id}-kind`}
          value={value.eventKind}
          onChange={(event) => {
            const eventKind = event.target.value as EventKind;
            onChange((current) => withEventKind(current, eventKind));
          }}
        >
          {EVENT_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {kind}
            </option>
          ))}
        </Select>
      </Field>

      <Field>
        <FieldLabel htmlFor={`${id}-classification`}>Classification</FieldLabel>
        <Select
          id={`${id}-classification`}
          value={value.classificationType}
          onChange={(event) => {
            const classificationType = event.target
              .value as (typeof CLASSIFICATION_TYPES)[number];
            onChange((current) => withClassificationType(current, classificationType));
          }}
        >
          {classificationsForEventKind(value.eventKind, CLASSIFICATION_TYPES).map((type) => (
            <option key={type} value={type}>
              {formatClassificationTypeLabel(type)}
            </option>
          ))}
        </Select>
      </Field>

      <MemberAttributionFields
        classificationType={value.classificationType}
        value={{
          personalOwnerMemberId: value.personalOwnerMemberId,
          paidByMemberId: value.payerMemberId,
          receivedByMemberId: value.receivedByMemberId,
        }}
        members={members}
        onChange={(next) =>
          onChange((current) => ({
            ...current,
            personalOwnerMemberId: next.personalOwnerMemberId,
            payerMemberId: next.paidByMemberId,
            receivedByMemberId: next.receivedByMemberId,
          }))
        }
      />
      <div className="empty:hidden sm:col-span-2">
        <SplitForSettlementField
          classificationType={value.classificationType}
          value={value.splitForSettlement}
          canSplit={members.length >= 2}
          warnWhenLeavingShared={warnWhenLeavingShared}
          onChange={(splitForSettlement) =>
            onChange((current) => ({ ...current, splitForSettlement }))
          }
        />
      </div>

      <div className="sm:col-span-2">
        <CategoryPicker
          label="Category"
          categories={data?.categoryCatalog ?? []}
          value={value.category}
          blankLabel="Uncategorized"
          onChange={(category, categoryId) =>
            onChange((current) => ({ ...current, category, categoryId: categoryId ?? "" }))
          }
        />
      </div>
    </div>
  );
}

export function RecurringMoneyFields<T extends MoneyFormState>({
  value,
  onChange,
  data,
  leading,
}: {
  value: T;
  onChange: FormUpdate<T>;
  data: RecurringPageData | null;
  leading?: ReactNode;
}) {
  const id = useId();
  const workspaceCurrency = data?.workspaceCurrency;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem]">
        {leading}
        <Field className={leading ? undefined : "sm:col-span-2"}>
          <FieldLabel htmlFor={`${id}-amount`}>Amount</FieldLabel>
          <Input
            id={`${id}-amount`}
            dir="ltr"
            inputMode="decimal"
            type="number"
            step="0.01"
            min="0.01"
            value={value.amount}
            onChange={(event) =>
              onChange((current) => ({ ...current, amount: event.target.value }))
            }
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-currency`}>Currency</FieldLabel>
          <CurrencyInput
            id={`${id}-currency`}
            value={value.currency}
            workspaceCurrency={workspaceCurrency ?? value.currency}
            onChange={(currency) =>
              onChange((current) => withCurrency(current, currency, workspaceCurrency))
            }
          />
        </Field>
      </div>
      {isForeignCurrency(value.currency, workspaceCurrency) ? (
        <NormalizationModeSelect
          policy={data?.fxPolicy}
          value={value.normalizationMode}
          onChange={(normalizationMode) =>
            onChange((current) => ({ ...current, normalizationMode }))
          }
        />
      ) : null}
    </>
  );
}

export function AmountVariesField({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (amountVaries: boolean) => void;
}) {
  return (
    <Switch
      isSelected={value}
      onChange={onChange}
      label="Amount varies each month"
      description="You'll enter the amount each month from Home. Nothing is added automatically."
    />
  );
}
