import { useEffect, useLayoutEffect, useRef, useState } from "react";

import type { ReviewWorkspaceState } from "./use-review-workspace-state";

export function useReviewBatchLayout(
  { isBulkModalOpen, selectedIds, setIsBulkModalOpen, preserveBulkFormOnCloseRef }: Pick<
    ReviewWorkspaceState,
    "isBulkModalOpen" | "selectedIds" | "setIsBulkModalOpen" | "preserveBulkFormOnCloseRef"
  >,
  { isStacked, isBatching }: { isStacked: boolean; isBatching: boolean },
) {
  const [batchDockBottom, setBatchDockBottom] = useState(0);
  const [batchDockHeight, setBatchDockHeight] = useState(0);
  const batchDockRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (isStacked || !isBulkModalOpen) return;
    preserveBulkFormOnCloseRef.current = true;
    setIsBulkModalOpen(false);
  }, [isStacked, isBulkModalOpen, preserveBulkFormOnCloseRef, setIsBulkModalOpen]);

  useEffect(() => {
    if (isBulkModalOpen) return;
    preserveBulkFormOnCloseRef.current = false;
  }, [isBulkModalOpen, preserveBulkFormOnCloseRef]);

  useLayoutEffect(() => {
    if (!isStacked || !isBatching) {
      setBatchDockHeight(0);
      return;
    }
    if (isBulkModalOpen) return;

    const bar = batchDockRef.current;
    const nav = document.querySelector(".app-mobile-nav");
    if (!(bar instanceof HTMLElement) || !(nav instanceof HTMLElement)) return;

    function measure(dock: HTMLElement, mobileNav: HTMLElement) {
      const navTop = mobileNav.getBoundingClientRect().top;
      const fontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const bottom = Math.round(window.innerHeight - navTop + 0.5 * fontSize);
      const height = Math.round(dock.getBoundingClientRect().height);
      setBatchDockBottom((current) => (current === bottom ? current : bottom));
      setBatchDockHeight((current) => (current === height ? current : height));
    }

    const updateDock = () => measure(bar, nav);
    updateDock();
    const observer = new ResizeObserver(updateDock);
    observer.observe(bar);
    observer.observe(nav);
    window.addEventListener("resize", updateDock);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateDock);
    };
  }, [isStacked, isBatching, isBulkModalOpen, selectedIds.length]);

  return { batchDockRef, batchDockBottom, batchDockHeight };
}
