import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";

export function ReviewMobileBatchBar({
  batchDockRef,
  batchDockBottom,
  isHidden,
  selectedIds,
  openBulkClassification,
  clearMarks,
}: {
  batchDockRef: React.RefObject<HTMLDivElement | null>;
  batchDockBottom: number;
  isHidden: boolean;
  selectedIds: string[];
  openBulkClassification: () => void;
  clearMarks: () => void;
}) {
  return createPortal(
    <div
      className="fixed inset-x-2 z-[90] flex items-center justify-between gap-4 rounded-2xl border border-default bg-surface/95 px-4 py-3 shadow-popover backdrop-blur-[18px] [@media(prefers-reduced-transparency:reduce)]:bg-surface [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none"
      ref={batchDockRef}
      hidden={isHidden}
      style={{ bottom: batchDockBottom }}
      role="region"
      aria-label="Batch classification"
    >
      <strong className="text-sm font-semibold text-primary">{selectedIds.length} marked</strong>
      <div className="flex items-center justify-end gap-2.5">
        <Button onClick={openBulkClassification}>Classify selected</Button>
        <Button variant="secondary" onClick={clearMarks}>Clear marks</Button>
      </div>
    </div>,
    document.body,
  );
}
