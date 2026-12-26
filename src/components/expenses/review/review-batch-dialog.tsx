import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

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
      isOutsideDismissable={false}
      title="Classify selected"
      description={`Apply one classification to ${selectedIds.length} selected transactions.`}
      footer={
        <>
          <Button variant="secondary" onClick={closeBulkClassification}>Cancel</Button>
          <Button disabled={isApplyingBulk} onClick={applyBulk}>
            {isApplyingBulk ? "Applying..." : "Apply to selected"}
          </Button>
        </>
      }
    >
      {bulkFields}
    </Modal>
  );
}
