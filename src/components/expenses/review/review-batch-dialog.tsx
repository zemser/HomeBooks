import { Modal } from "@/components/shared/modal";

export function ReviewBatchDialog({
  isBulkModalOpen,
  handleBulkDialogClose,
  selectedIds,
  bulkFields,
  isApplyingBulk,
  applyBulk,
  closeBulkClassification,
}: {
  isBulkModalOpen: boolean;
  handleBulkDialogClose: () => void;
  selectedIds: string[];
  bulkFields: React.ReactNode;
  isApplyingBulk: boolean;
  applyBulk: () => void;
  closeBulkClassification: () => void;
}) {
  return (
    <Modal
      open={isBulkModalOpen}
      onClose={handleBulkDialogClose}
      title="Classify selected"
      description={`Apply one classification to ${selectedIds.length} selected transactions.`}
      allowContentOverflow
    >
      <div className="stack">
        {bulkFields}
        <div className="action-row">
          <button className="button" type="button" disabled={isApplyingBulk} onClick={applyBulk}>
            {isApplyingBulk ? "Applying..." : "Apply to selected"}
          </button>
          <button className="button button-secondary" type="button" onClick={closeBulkClassification}>Cancel</button>
        </div>
      </div>
    </Modal>
  );
}
