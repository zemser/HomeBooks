import type * as React from "react";

import { cn } from "@/lib/cn";

export function Field({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("grid gap-1.5", className)} {...props} />;
}

export interface FieldLabelProps
  extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean;
}

export function FieldLabel({
  required = false,
  className,
  children,
  ...props
}: FieldLabelProps) {
  return (
    <label
      className={cn("text-sm font-medium leading-none text-primary", className)}
      {...props}
    >
      {children}
      {required ? (
        <span className="ms-1 text-status-negative" aria-hidden="true">
          *
        </span>
      ) : null}
    </label>
  );
}

export function FieldDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn("text-xs leading-relaxed text-muted", className)}
      {...props}
    />
  );
}

export function FieldError({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  if (!children) {
    return null;
  }

  return (
    <p
      role="alert"
      className={cn(
        "text-xs font-medium leading-relaxed text-status-negative",
        className,
      )}
      {...props}
    >
      {children}
    </p>
  );
}
