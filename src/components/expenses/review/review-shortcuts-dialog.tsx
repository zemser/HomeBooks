import { Modal } from "@/components/shared/modal";

export function ReviewShortcutsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Keyboard shortcuts"
      description="Review transactions without leaving the keyboard. Shortcuts pause while you type in a field."
    >
      <dl className="shortcut-list">
        <div><dt><kbd>↑</kbd> <kbd>↓</kbd></dt><dd>Previous or next transaction</dd></div>
        <div><dt><kbd>1</kbd>–<kbd>5</kbd></dt><dd>Choose classification type</dd></div>
        <div><dt><kbd>C</kbd></dt><dd>Open category search</dd></div>
        <div><dt><kbd>R</kbd></dt><dd>Toggle exact merchant rule</dd></div>
        <div><dt><kbd>S</kbd></dt><dd>Skip for now</dd></div>
        <div><dt><kbd>⌘</kbd>/<kbd>Ctrl</kbd> + <kbd>Enter</kbd></dt><dd>Save this row, or apply to marked rows</dd></div>
        <div><dt><kbd>?</kbd></dt><dd>Open this help</dd></div>
      </dl>
    </Modal>
  );
}
