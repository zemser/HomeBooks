"use client";

import { useId } from "react";

import { CLASSIFICATION_TYPES, type ClassificationType } from "@/features/expenses/constants";
import { formatClassificationTypeLabel } from "@/features/expenses/presentation";
import { cn } from "@/lib/cn";

const descriptions: Record<ClassificationType, string> = {
  personal: "Counts as one person’s spending",
  shared: "Counts as both of yours",
  income: "Money received",
  transfer: "Movement between your accounts",
  ignore: "Exclude from spending reports",
};

type ClassificationTypePickerProps = {
  value: ClassificationType | "";
  onChange: (value: ClassificationType) => void;
  disabled?: boolean;
  legend?: string;
};

export function ClassificationTypePicker({
  value,
  onChange,
  disabled = false,
  legend = "How should this transaction be treated?",
}: ClassificationTypePickerProps) {
  const groupName = useId();
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" disabled={disabled}>
      <legend className="mb-2 text-sm font-medium text-primary">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {CLASSIFICATION_TYPES.map((type, index) => {
          const isSelected = value === type;
          return (
            <label
              className={cn(
                "relative inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-primary/35 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
                isSelected
                  ? "border-accent-primary bg-accent-soft text-accent-text"
                  : "border-default bg-surface text-primary hover:border-strong hover:bg-subtle",
              )}
              title={descriptions[type]}
              key={type}
            >
              <input
                className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                type="radio"
                name={groupName}
                value={type}
                checked={isSelected}
                aria-describedby={`${groupName}-${type}-description`}
                onChange={() => onChange(type)}
              />
              <span
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-muted tabular-nums-lining"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <span>{formatClassificationTypeLabel(type)}</span>
              <span id={`${groupName}-${type}-description`} className="sr-only">
                {descriptions[type]}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
