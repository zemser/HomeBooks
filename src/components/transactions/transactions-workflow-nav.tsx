"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { LinkTab, LinkTabs } from "@/components/ui/link-tabs";

const workflowItems = [
  { href: "/transactions", label: "Import" },
  { href: "/transactions/review", label: "Review", attention: "review" as const },
  { href: "/transactions/all", label: "History" },
];

export function TransactionsWorkflowNav({
  reviewBadge,
}: {
  reviewBadge: React.ReactNode;
}) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const shownHref = pendingHref ?? pathname;
  const alive = useRef(true);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  return (
    <LinkTabs
      aria-label="Transactions workflow"
      variant="pill"
      className="transactions-workflow-nav max-w-full flex-[0_1_auto] not-min-[721px]:flex not-min-[721px]:basis-full"
    >
      {workflowItems.map((item) => (
        <LinkTab
          href={item.href}
          active={shownHref === item.href}
          current={pathname === item.href}
          badge={item.attention === "review" ? reviewBadge : undefined}
          className="min-h-[2.125rem] justify-center transition-[color,background-color,box-shadow,scale] duration-150 ease-out motion-safe:active:scale-[0.97] not-min-[721px]:flex-[1_0_auto] [&>span:empty]:hidden"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            const href = item.href;
            setPendingHref(href);
            function release(upEvent: PointerEvent) {
              window.removeEventListener("pointerup", release);
              window.removeEventListener("pointercancel", release);
              if (!alive.current) return;
              const link = event.currentTarget;
              if (!(link instanceof HTMLElement)) return;
              const box = link.getBoundingClientRect();
              const inside =
                upEvent.clientX >= box.left &&
                upEvent.clientX <= box.right &&
                upEvent.clientY >= box.top &&
                upEvent.clientY <= box.bottom;
              if (!inside) {
                setPendingHref((current) => (current === href ? null : current));
              }
            }
            window.addEventListener("pointerup", release);
            window.addEventListener("pointercancel", release);
          }}
          key={item.href}
        >
          {item.label}
        </LinkTab>
      ))}
    </LinkTabs>
  );
}
