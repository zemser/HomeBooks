import { Modal } from "@/components/shared/modal";

export function ReviewBatchDialog({
  isBulkModalOpen,
  handleBulkDialogClose,
  selectedIds,
  bulkFields,
  isSavingBulk,
  isSubmittingBulk,
  startSavingBulk,
  runBulkClassification,
  closeBulkClassification,
}: {
  isBulkModalOpen: boolean;
  handleBulkDialogClose: () => void;
  selectedIds: string[];
  bulkFields: React.ReactNode;
  isSavingBulk: boolean;
  isSubmittingBulk: boolean;
  startSavingBulk: (callback: () => void) => void;
  runBulkClassification: () => Promise<void>;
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
          <button className="button" type="button" disabled={isSavingBulk || isSubmittingBulk} onClick={() => startSavingBulk(() => void runBulkClassification())}>
            {isSavingBulk || isSubmittingBulk ? "Applying..." : "Apply to selected"}
          </button>
          <button className="button button-secondary" type="button" onClick={closeBulkClassification}>Cancel</button>
        </div>
      </div>
    </Modal>
  );
}
