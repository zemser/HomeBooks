import type { InputHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/cn";

const checkboxInputClass =
  "h-4 w-4 shrink-0 cursor-pointer rounded-sm accent-accent-primary outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed";

export function ReviewCheckbox({
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return <input type="checkbox" className={cn(checkboxInputClass, className)} {...props} />;
}

export function ReviewCheckboxField({
  children,
  disabled,
  ...inputProps
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "children"> & { children: ReactNode }) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-2.5 text-sm font-medium leading-5 text-primary",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <ReviewCheckbox className="mt-0.5" disabled={disabled} {...inputProps} />
      <span className="min-w-0">{children}</span>
    </label>
  );
}
