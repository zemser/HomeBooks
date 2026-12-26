"use client";

import { FileSpreadsheet, PenLine, Plus, TrendingUp } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPopover,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";

export type GlobalAddMenuLayout = "sidebar" | "header";

const GLOBAL_ADD_ITEMS = [
  {
    id: "import-statement",
    label: "Import bank statement",
    href: "/transactions",
    Icon: FileSpreadsheet,
  },
  {
    id: "update-investments",
    label: "Update investment snapshot",
    href: "/investments?update=1",
    Icon: TrendingUp,
  },
  {
    id: "add-manual-entry",
    label: "Add manual entry",
    href: "/transactions/all?add=manual",
    Icon: PenLine,
  },
] as const;

export function GlobalAddMenu({ layout }: { layout: GlobalAddMenuLayout }) {
  const isSidebar = layout === "sidebar";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-testid="global-add-trigger"
        aria-haspopup="menu"
        aria-label={isSidebar ? undefined : "Add or import"}
        className={cn(
          buttonVariants({ variant: "primary", size: isSidebar ? "sm" : "icon" }),
          "border-transparent",
          isSidebar ? "w-full" : "h-10 w-10 shrink-0 rounded-full",
        )}
      >
        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
        {isSidebar ? <span>Add / Import</span> : null}
      </DropdownMenuTrigger>

      <DropdownMenuPopover
        placement={isSidebar ? "bottom start" : "bottom end"}
        className="min-w-60 max-w-[min(18rem,calc(100vw-2rem))]"
      >
        <DropdownMenuContent aria-label="Add or import">
          {GLOBAL_ADD_ITEMS.map(({ id, label, href, Icon }) => (
            <DropdownMenuItem
              key={id}
              id={id}
              href={href}
              icon={<Icon className="h-4 w-4" />}
            >
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenuPopover>
    </DropdownMenu>
  );
}
