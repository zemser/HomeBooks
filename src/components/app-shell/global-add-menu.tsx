"use client";

import { FileSpreadsheet, PenLine, Plus, TrendingUp } from "lucide-react";
import { usePathname } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPopover,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/cn";

type GlobalAddMenuLayout = "sidebar" | "header";

type SheetRequest = { name: string; value: string };

const GLOBAL_ADD_ITEMS: {
  label: string;
  pathname: string;
  sheetRequest?: SheetRequest;
  Icon: typeof Plus;
}[] = [
  {
    label: "Import bank statement",
    pathname: "/transactions",
    Icon: FileSpreadsheet,
  },
  {
    label: "Update investment snapshot",
    pathname: "/investments",
    sheetRequest: { name: "update", value: "1" },
    Icon: TrendingUp,
  },
  {
    label: "Add manual entry",
    pathname: "/transactions/all",
    sheetRequest: { name: "add", value: "manual" },
    Icon: PenLine,
  },
];

function hrefFor(pathname: string, sheetRequest?: SheetRequest) {
  return sheetRequest ? `${pathname}?${sheetRequest.name}=${sheetRequest.value}` : pathname;
}

// On the target route a navigation would drop the page's own query (view,
// month, filters) and add a Back step, so the request joins the current URL.
function requestSheetOnCurrentRoute({ name, value }: SheetRequest) {
  const params = new URLSearchParams(window.location.search);
  params.set(name, value);
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}?${params.toString()}${window.location.hash}`,
  );
}

export function GlobalAddMenu({ layout }: { layout: GlobalAddMenuLayout }) {
  const currentPathname = usePathname();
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
          isSidebar ? "w-full" : "h-10 w-10 rounded-full",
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
          {GLOBAL_ADD_ITEMS.map(({ label, pathname, sheetRequest, Icon }) => {
            const inPlaceRequest =
              sheetRequest && pathname === currentPathname ? sheetRequest : null;
            return (
              <DropdownMenuItem
                key={pathname}
                id={pathname}
                href={inPlaceRequest ? undefined : hrefFor(pathname, sheetRequest)}
                onAction={
                  inPlaceRequest ? () => requestSheetOnCurrentRoute(inPlaceRequest) : undefined
                }
                icon={<Icon className="h-4 w-4" />}
              >
                {label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenuPopover>
    </DropdownMenu>
  );
}
