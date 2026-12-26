import { ConfirmationModal } from "@/components/shared/confirmation-modal";

import type { RecurringConfirm } from "./recurring-version-utils";

type PendingConfirmActions = {
  isSavingEdit: boolean;
  isSavingVersionEdit: boolean;
  isDeleting: boolean;
  isDeletingVersion: boolean;
};

function confirmDialogCopy(
  dialog: RecurringConfirm,
  ruleTitle: string | undefined,
  pending: PendingConfirmActions,
) {
  if (dialog.kind === "delete-rule") {
    return {
      title: ruleTitle ? `Delete ${ruleTitle}?` : "Delete this rule?",
      description: "This removes its recurring rows from reports.",
      confirmLabel: pending.isDeleting ? "Deleting..." : "Delete rule",
      danger: true,
    };
  }

  if (dialog.kind === "delete-version") {
    return {
      title: dialog.title,
      description: dialog.description,
      confirmLabel: pending.isDeletingVersion ? "Removing..." : "Remove change",
      danger: true,
    };
  }

  return {
    title: dialog.title,
    description: dialog.description,
    confirmLabel: dialog.kind === "save-rule"
      ? (pending.isSavingEdit ? "Saving..." : "Update reports")
      : (pending.isSavingVersionEdit ? "Saving..." : "Update reports"),
    danger: false,
  };
}

export function RecurringConfirmDialog({
  dialog,
  ruleTitle,
  pending,
  onClose,
  onConfirm,
}: {
  dialog: RecurringConfirm | null;
  ruleTitle: string | undefined;
  pending: PendingConfirmActions;
  onClose: () => void;
  onConfirm: (dialog: RecurringConfirm) => void;
}) {
  if (!dialog) {
    return null;
  }

  const copy = confirmDialogCopy(dialog, ruleTitle, pending);

  return (
          <ConfirmationModal
            open
            title={copy.title}
            description={copy.description}
            confirmLabel={copy.confirmLabel}
            danger={copy.danger}
            confirmDisabled={
              pending.isSavingEdit || pending.isSavingVersionEdit || pending.isDeleting || pending.isDeletingVersion
            }
            onClose={onClose}
            onConfirm={() => onConfirm(dialog)}
          />
  );
}
