"use client";

import { useId, useState, type FormEvent } from "react";
import { Dialog, DialogTrigger } from "react-aria-components/Dialog";

import { Button } from "@/components/ui/button";
import { DropdownMenuPopover, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  describeEnteredAmountError,
  normalizeEnteredAmountInput,
  toEnteredAmountInputValue,
} from "@/features/recurring/entered-amount";

export type MonthCloseAmountPopoverProps = {
  accessibleName: string;
  monthLabel: string;
  currency: string;
  suggestedAmount: string;
  triggerClassName: string;
  onSave: (amount: string) => void;
};

export function MonthCloseAmountPopover(props: MonthCloseAmountPopoverProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(() => toEnteredAmountInputValue(props.suggestedAmount));
  const [error, setError] = useState<string | null>(null);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextError = describeEnteredAmountError(draft);
    setError(nextError);
    if (nextError) return;
    setIsOpen(false);
    props.onSave(normalizeEnteredAmountInput(draft));
  }

  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger
        className={props.triggerClassName}
        data-line-action="enter-amount"
        aria-label={`Enter amount for ${props.accessibleName}`}
      >
        Enter amount
      </DropdownMenuTrigger>
      <DropdownMenuPopover className="w-72 max-w-[calc(100vw-2rem)] p-3">
        <Dialog aria-label={`Amount for ${props.accessibleName}`} className="outline-none">
          <form noValidate onSubmit={save} className="grid gap-3">
            <Field>
              <FieldLabel htmlFor={inputId}>
                {props.monthLabel} amount ({props.currency})
              </FieldLabel>
              <Input
                id={inputId}
                autoFocus
                dir="ltr"
                inputMode="decimal"
                autoComplete="off"
                className="tabular-nums lining-nums"
                value={draft}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (error) setError(describeEnteredAmountError(event.target.value));
                }}
                onBlur={() => setError(describeEnteredAmountError(draft))}
              />
              <FieldError id={errorId}>{error}</FieldError>
            </Field>
            <Button type="submit" size="sm" className="h-11 sm:h-8">
              Save amount
            </Button>
          </form>
        </Dialog>
      </DropdownMenuPopover>
    </DialogTrigger>
  );
}
