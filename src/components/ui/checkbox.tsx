"use client";

import type * as React from "react";
import {
  Checkbox as AriaCheckbox,
  type CheckboxProps as AriaCheckboxProps,
} from "react-aria-components/Checkbox";
import {
  Switch as AriaSwitch,
  type SwitchProps as AriaSwitchProps,
} from "react-aria-components/Switch";
import { Check, Minus } from "lucide-react";

import { cn } from "@/lib/cn";

export interface CheckboxProps
  extends Omit<AriaCheckboxProps, "children" | "className"> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function Checkbox({
  label,
  description,
  children,
  className,
  ...props
}: CheckboxProps) {
  const labelContent = label ?? children;

  return (
    <AriaCheckbox
      className={cn(
        "group inline-flex cursor-pointer items-start gap-2.5 text-sm text-primary data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      {({ isSelected, isIndeterminate, isFocusVisible }) => {
        const checked = isSelected || isIndeterminate;

        return (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors",
                checked
                  ? "border-accent-primary bg-accent-primary text-accent-on-primary"
                  : "border-strong bg-surface text-transparent group-hover:border-accent-primary/60",
                isFocusVisible &&
                  "ring-2 ring-accent-primary/40 ring-offset-2 ring-offset-surface",
              )}
            >
              {isIndeterminate ? (
                <Minus className="h-3 w-3 stroke-[2.5]" />
              ) : isSelected ? (
                <Check className="h-3 w-3 stroke-[2.5]" />
              ) : null}
            </span>
            {labelContent || description ? (
              <span className="grid gap-0.5">
                {labelContent ? (
                  <span className="font-medium leading-5 text-primary">
                    {labelContent}
                  </span>
                ) : null}
                {description ? (
                  <span className="text-xs leading-relaxed text-muted">
                    {description}
                  </span>
                ) : null}
              </span>
            ) : null}
          </>
        );
      }}
    </AriaCheckbox>
  );
}

export interface SwitchProps
  extends Omit<AriaSwitchProps, "children" | "className"> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function Switch({
  label,
  description,
  children,
  className,
  ...props
}: SwitchProps) {
  const labelContent = label ?? children;

  return (
    <AriaSwitch
      className={cn(
        "group inline-flex cursor-pointer items-start gap-3 text-sm text-primary data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      {({ isSelected, isFocusVisible }) => (
        <>
          <span
            aria-hidden="true"
            className={cn(
              "mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border p-0.5 transition-colors",
              isSelected
                ? "border-accent-primary bg-accent-primary"
                : "border-strong bg-subtle",
              isFocusVisible &&
                "ring-2 ring-accent-primary/40 ring-offset-2 ring-offset-surface",
            )}
          >
            <span
              className={cn(
                "block h-3.5 w-3.5 rounded-full shadow-xs motion-safe:transition-transform",
                isSelected
                  ? "translate-x-4 bg-accent-on-primary rtl:-translate-x-4"
                  : "translate-x-0 bg-surface",
              )}
            />
          </span>
          {labelContent || description ? (
            <span className="grid gap-0.5">
              {labelContent ? (
                <span className="font-medium leading-5 text-primary">
                  {labelContent}
                </span>
              ) : null}
              {description ? (
                <span className="text-xs leading-relaxed text-muted">
                  {description}
                </span>
              ) : null}
            </span>
          ) : null}
        </>
      )}
    </AriaSwitch>
  );
}
