"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function MonthlyCloseDisclosure({
  defaultOpen,
  summary,
  children,
}: {
  defaultOpen: boolean;
  summary: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div className="space-y-2" data-testid="home-monthly-close">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {summary}
        <Button
          variant="ghost"
          size="md"
          className="-mx-2 px-2 text-current hover:bg-current/10"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
        >
          {open ? "Hide steps" : "Show steps"}
          <ChevronDown
            className={cn("h-4 w-4", open && "rotate-180")}
            aria-hidden="true"
          />
        </Button>
      </div>
      <div id={panelId} hidden={!open}>
        {children}
      </div>
    </div>
  );
}
