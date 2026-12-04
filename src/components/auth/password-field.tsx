"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type PasswordFieldProps = {
  autoComplete: "current-password" | "new-password";
  hint?: string;
  minLength?: number;
  name?: string;
  pattern?: string;
  title?: string;
};

export function PasswordField({
  autoComplete,
  hint,
  minLength,
  name = "password",
  pattern,
  title,
}: PasswordFieldProps) {
  const inputId = useId();
  const hintId = useId();
  const [visible, setVisible] = useState(false);

  return (
    <Field>
      <FieldLabel htmlFor={inputId}>Password</FieldLabel>
      <div className="relative">
        <Input
          aria-describedby={hint ? hintId : undefined}
          autoComplete={autoComplete}
          className="pr-11"
          id={inputId}
          minLength={minLength}
          name={name}
          pattern={pattern}
          required
          title={title}
          type={visible ? "text" : "password"}
        />
        <button
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-1 my-auto inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Eye aria-hidden="true" className="h-4 w-4" />
          )}
        </button>
      </div>
      {hint ? <FieldDescription id={hintId}>{hint}</FieldDescription> : null}
    </Field>
  );
}
