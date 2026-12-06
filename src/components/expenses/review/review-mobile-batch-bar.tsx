import { createPortal } from "react-dom";

export function ReviewMobileBatchBar({
  batchDockRef,
  batchDockBottom,
  selectedIds,
  openBulkClassification,
  clearMarks,
}: {
  batchDockRef: React.RefObject<HTMLDivElement | null>;
  batchDockBottom: number;
  selectedIds: string[];
  openBulkClassification: () => void;
  clearMarks: () => void;
}) {
  return createPortal(
    <div
      className="review-batch-dock"
      ref={batchDockRef}
      style={{ bottom: batchDockBottom }}
      role="region"
      aria-label="Batch classification"
    >
      <strong>{selectedIds.length} marked</strong>
      <div className="action-row">
        <button className="button" type="button" onClick={openBulkClassification}>
          Classify selected
        </button>
        <button className="button button-secondary" type="button" onClick={clearMarks}>
          Clear marks
        </button>
      </div>
    </div>,
    document.body,
  );
}
