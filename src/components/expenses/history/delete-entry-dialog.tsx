import { Modal } from "@/components/shared/modal";
import type { OneTimeManualEntryItem } from "@/features/manual-entries/types";

export function DeleteEntryDialog({
  entry,
  isDeleting,
  onClose,
  onConfirm,
}: {
  entry: OneTimeManualEntryItem | null;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: (manualEntryId: string) => void;
}) {
  return (
    <Modal
      open={Boolean(entry)}
      onClose={onClose}
      title="Delete this entry?"
      description={
        entry
          ? `“${entry.title}” will be permanently removed.`
          : undefined
      }
    >
      <div className="action-row modal-actions-end">
        <button
          className="button button-secondary"
          type="button"
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          className="button button-danger"
          type="button"
          disabled={isDeleting || !entry}
          onClick={() => {
            if (entry) onConfirm(entry.id);
          }}
        >
          {isDeleting ? "Deleting..." : "Delete entry"}
        </button>
      </div>
    </Modal>
  );
}
