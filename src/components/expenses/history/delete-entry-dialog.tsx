import { ConfirmationModal } from "@/components/ui/confirmation-modal";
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
    <ConfirmationModal
      open={Boolean(entry)}
      title="Delete this entry?"
      description={entry ? `“${entry.title}” will be permanently removed.` : ""}
      confirmLabel={isDeleting ? "Deleting..." : "Delete entry"}
      loading={isDeleting}
      confirmDisabled={!entry}
      onClose={onClose}
      onConfirm={() => {
        if (entry) onConfirm(entry.id);
      }}
    />
  );
}
