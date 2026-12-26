import type * as React from "react";

import { cn } from "@/lib/cn";

export function Kbd({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        "inline-flex min-h-5 min-w-5 items-center justify-center rounded-md border border-b-2 border-default bg-subtle px-1 font-sans text-xs font-medium leading-none text-muted",
        className,
      )}
      {...props}
    />
  );
}
