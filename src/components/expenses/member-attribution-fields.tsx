import { useId, type Ref } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Select } from "@/components/ui/select";

import {
  classificationIsReportable,
  type ClassificationType,
} from "@/features/expenses/constants";
import {
  classificationAllowsPayer,
  classificationAllowsPersonalOwner,
  classificationAllowsRecipient,
} from "@/features/expenses/payer";
import type { WorkspaceMemberOption } from "@/features/expenses/types";

export type MemberAttributionFormValue = {
  personalOwnerMemberId: string;
  paidByMemberId: string;
  receivedByMemberId: string;
};

export function emptyMemberAttributionFormValue(): MemberAttributionFormValue {
  return {
    personalOwnerMemberId: "",
    paidByMemberId: "",
    receivedByMemberId: "",
  };
}

export function memberAttributionForClassificationType(
  classificationType: ClassificationType,
  current: MemberAttributionFormValue,
  accountOwnerMemberId = "",
): MemberAttributionFormValue {
  const accountOwner = accountOwnerMemberId || "";

  return {
    personalOwnerMemberId: classificationAllowsPersonalOwner(classificationType)
      ? current.personalOwnerMemberId || accountOwner
      : "",
    paidByMemberId: classificationAllowsPayer(classificationType)
      ? accountOwner || current.paidByMemberId
      : "",
    receivedByMemberId: classificationAllowsRecipient(classificationType)
      ? current.receivedByMemberId || accountOwner
      : "",
  };
}

type MemberSelectFieldProps = {
  id: string;
  label: string;
  value: string;
  members: WorkspaceMemberOption[];
  onChange: (memberId: string) => void;
  blankLabel?: string | null;
  description?: string | null;
  selectRef?: Ref<HTMLSelectElement>;
};

function MemberSelectField({
  id,
  label,
  value,
  members,
  onChange,
  blankLabel = "Unassigned",
  description = null,
  selectRef,
}: MemberSelectFieldProps) {
  const descriptionId = `${id}-description`;

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        id={id}
        ref={selectRef}
        aria-describedby={description ? descriptionId : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {blankLabel !== null ? <option value="">{blankLabel}</option> : null}
        {members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.displayName}
          </option>
        ))}
      </Select>
      {description ? (
        <FieldDescription id={descriptionId}>{description}</FieldDescription>
      ) : null}
    </Field>
  );
}

export function MemberAttributionFields({
  classificationType,
  value,
  members,
  onChange,
  personalOwnerSelectRef,
  accountOwnerMemberId = null,
  accountOwnerLabel = null,
  lockPayerToAccount = false,
}: {
  classificationType: ClassificationType | "";
  value: MemberAttributionFormValue;
  members: WorkspaceMemberOption[];
  onChange: (value: MemberAttributionFormValue) => void;
  personalOwnerSelectRef?: Ref<HTMLSelectElement>;
  accountOwnerMemberId?: string | null;
  accountOwnerLabel?: string | null;
  lockPayerToAccount?: boolean;
}) {
  const fieldId = useId();

  if (!classificationType || !classificationIsReportable(classificationType)) {
    return null;
  }

  const showPersonalOwner = classificationAllowsPersonalOwner(classificationType);
  const showPaidBy = classificationAllowsPayer(classificationType) && !lockPayerToAccount;
  const showReceivedBy = classificationAllowsRecipient(classificationType) && !lockPayerToAccount;
  const ownerLabel = accountOwnerLabel
    ?? members.find((member) => member.id === accountOwnerMemberId)?.displayName
    ?? null;
  const personalOwnerDescription = !lockPayerToAccount
    ? null
    : ownerLabel
      ? `This account belongs to ${ownerLabel}. Change this only if the expense was for someone else.`
      : "Leave this as each account owner unless these expenses were for someone else.";

  return (
    <>
      {showPersonalOwner ? (
        <MemberSelectField
          id={`${fieldId}-personal-owner`}
          label="Whose personal expense?"
          value={value.personalOwnerMemberId}
          members={members}
          selectRef={personalOwnerSelectRef}
          blankLabel={
            accountOwnerMemberId
              ? null
              : lockPayerToAccount
                ? "Each account owner"
                : "Unassigned"
          }
          description={personalOwnerDescription}
          onChange={(personalOwnerMemberId) =>
            onChange({ ...value, personalOwnerMemberId })
          }
        />
      ) : null}

      {showPaidBy ? (
        <MemberSelectField
          id={`${fieldId}-paid-by`}
          label="Paid by"
          value={value.paidByMemberId}
          members={members}
          onChange={(paidByMemberId) => onChange({ ...value, paidByMemberId })}
        />
      ) : null}

      {showReceivedBy ? (
        <MemberSelectField
          id={`${fieldId}-received-by`}
          label="Received by"
          value={value.receivedByMemberId}
          members={members}
          onChange={(receivedByMemberId) => onChange({ ...value, receivedByMemberId })}
        />
      ) : null}

      {lockPayerToAccount && !showPersonalOwner && classificationAllowsPayer(classificationType) ? (
        <FieldDescription>
          {ownerLabel ? `Paid from ${ownerLabel}’s account.` : "Paid from each selected account."}
        </FieldDescription>
      ) : null}

      {lockPayerToAccount && classificationAllowsRecipient(classificationType) ? (
        <FieldDescription>
          {ownerLabel ? `Received into ${ownerLabel}’s account.` : "Received into each selected account."}
        </FieldDescription>
      ) : null}
    </>
  );
}

export function SplitForSettlementField({
  classificationType,
  value,
  onChange,
  canSplit,
  warnWhenLeavingShared = false,
}: {
  classificationType: ClassificationType | "";
  value: boolean;
  onChange: (value: boolean) => void;
  canSplit: boolean;
  warnWhenLeavingShared?: boolean;
}) {
  if (warnWhenLeavingShared && classificationType && classificationType !== "shared") {
    return (
      <FieldDescription>
        Changing this away from shared drops confirmed split tracking.
      </FieldDescription>
    );
  }

  if (classificationType !== "shared" || !canSplit) {
    return null;
  }

  return (
    <Checkbox
      isSelected={value}
      onChange={onChange}
      label="Split this later"
      description="Adds this to shared balances. Leave off for ordinary shared spending like rent or groceries."
    />
  );
}
