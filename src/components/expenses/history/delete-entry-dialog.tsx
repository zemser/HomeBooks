import { ConfirmationModal } from "@/components/ui/confirmation-modal";

import type { HistoryEditorsState } from "./use-history-editors";

export function DeleteEntryDialog({ editors }: { editors: HistoryEditorsState }) {
  const {
    deleteConfirmationEntry: entry,
    isDeletingManualEntry: isDeleting,
    setDeleteConfirmationId,
    removeManualEntry,
  } = editors;

  return (
    <ConfirmationModal
      open={Boolean(entry)}
      title="Delete this entry?"
      description={entry ? `“${entry.title}” will be permanently removed.` : ""}
      confirmLabel={isDeleting ? "Deleting..." : "Delete entry"}
      loading={isDeleting}
      confirmDisabled={!entry}
      onClose={() => setDeleteConfirmationId(null)}
      onConfirm={() => {
        if (entry) removeManualEntry(entry.id);
      }}
    />
  );
}
