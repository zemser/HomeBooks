import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

export const disclosureClass = "group min-w-0 rounded-xl border border-default bg-surface";

export function DisclosureSummary({ children }: { children: ReactNode }) {
  return (
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-primary outline-none hover:bg-subtle/60 focus-visible:ring-2 focus-visible:ring-accent-primary/40 [&::-webkit-details-marker]:hidden">
      <span>{children}</span>
      <ChevronDown
        className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
        aria-hidden="true"
      />
    </summary>
  );
}
