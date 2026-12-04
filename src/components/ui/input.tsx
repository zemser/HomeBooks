import type * as React from "react";

import { cn } from "@/lib/cn";

const BASE_FIELD_CLASS =
  "w-full rounded-lg border border-default bg-surface px-3 text-sm text-primary placeholder:text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/35 focus-visible:border-accent-primary disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-status-negative-border";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  wrapperClassName?: string;
  ref?: React.Ref<HTMLInputElement>;
}

export function Input({
  leadingIcon,
  trailingIcon,
  wrapperClassName,
  className,
  ref,
  ...props
}: InputProps) {
  if (!leadingIcon && !trailingIcon) {
    return (
      <input
        ref={ref}
        className={cn(BASE_FIELD_CLASS, "h-10", className)}
        {...props}
      />
    );
  }

  return (
    <div className={cn("relative flex items-center", wrapperClassName)}>
      {leadingIcon ? (
        <span
          className="pointer-events-none absolute start-3 inline-flex items-center text-muted [&>svg]:h-4 [&>svg]:w-4"
          aria-hidden="true"
        >
          {leadingIcon}
        </span>
      ) : null}
      <input
        ref={ref}
        className={cn(
          BASE_FIELD_CLASS,
          "h-10",
          leadingIcon && "ps-9",
          trailingIcon && "pe-9",
          className,
        )}
        {...props}
      />
      {trailingIcon ? (
        <span
          className="pointer-events-none absolute end-3 inline-flex items-center text-muted [&>svg]:h-4 [&>svg]:w-4"
          aria-hidden="true"
        >
          {trailingIcon}
        </span>
      ) : null}
    </div>
  );
}

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  ref?: React.Ref<HTMLTextAreaElement>;
}

export function Textarea({ className, ref, ...props }: TextareaProps) {
  return (
    <textarea
      ref={ref}
      className={cn(BASE_FIELD_CLASS, "min-h-24 py-2.5", className)}
      {...props}
    />
  );
}
