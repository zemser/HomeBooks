"use client";

import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";

export function TransactionsPageFrame({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isReview = pathname === "/transactions/review";
  const isHistory = pathname === "/transactions/all";

  return (
    <div
      className={cn(
        "page-shell transactions-shell flex flex-wrap items-center gap-x-4 gap-y-[0.65rem] pt-3",
        "[&>:not(header,nav)]:min-w-0 [&>:not(header,nav)]:flex-[1_0_100%]",
        isReview && "transactions-review-shell pb-3",
        (isReview || isHistory) && "tool-shell",
      )}
    >
      {children}
    </div>
  );
}
