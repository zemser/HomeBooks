import { useId } from "react";

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { StatusBanner } from "@/components/ui/status-banner";
import {
  NORMALIZATION_MODE_OPTIONS,
  type NormalizationMode,
} from "@/features/recurring/constants";

type NormalizationModeSelectProps = {
  value: NormalizationMode;
  policy?: import("@/db/schema").ValuationPolicy;
  onChange: (mode: NormalizationMode) => void;
};

export function NormalizationModeSelect({
  value,
  policy,
  onChange,
}: NormalizationModeSelectProps) {
  const id = useId();

  if (policy === "previous-month-v1") {
    return (
      <StatusBanner tone="info" role="note">
        Each payment uses the previous month’s average exchange rate.
      </StatusBanner>
    );
  }
  const selectedOption = NORMALIZATION_MODE_OPTIONS.find((option) => option.value === value);

  return (
    <Field>
      <FieldLabel htmlFor={id}>Foreign-currency handling</FieldLabel>
      <Select
        id={id}
        aria-describedby={`${id}-description`}
        value={value}
        onChange={(event) => onChange(event.target.value as NormalizationMode)}
      >
        {NORMALIZATION_MODE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
      <FieldDescription id={`${id}-description`}>
        {selectedOption?.description} Foreign-currency conversion currently uses a placeholder
        1:1 rate.
      </FieldDescription>
    </Field>
  );
}
