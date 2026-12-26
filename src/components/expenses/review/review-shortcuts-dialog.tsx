import { Kbd } from "@/components/ui/kbd";
import { Modal } from "@/components/ui/modal";

const SHORTCUT_ROW_CLASS =
  "grid grid-cols-[minmax(7rem,0.8fr)_1.2fr] items-center gap-4 border-b border-default py-3 last:border-b-0 max-[480px]:grid-cols-1 max-[480px]:gap-1.5";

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
      <dl className="m-0 grid text-sm">
        <div className={SHORTCUT_ROW_CLASS}><dt className="flex flex-wrap items-center gap-1"><Kbd>↑</Kbd> <Kbd>↓</Kbd></dt><dd className="m-0 text-muted">Previous or next transaction</dd></div>
        <div className={SHORTCUT_ROW_CLASS}><dt className="flex flex-wrap items-center gap-1"><Kbd>1</Kbd>–<Kbd>5</Kbd></dt><dd className="m-0 text-muted">Choose classification type</dd></div>
        <div className={SHORTCUT_ROW_CLASS}><dt className="flex flex-wrap items-center gap-1"><Kbd>C</Kbd></dt><dd className="m-0 text-muted">Open category search</dd></div>
        <div className={SHORTCUT_ROW_CLASS}><dt className="flex flex-wrap items-center gap-1"><Kbd>R</Kbd></dt><dd className="m-0 text-muted">Toggle exact merchant rule</dd></div>
        <div className={SHORTCUT_ROW_CLASS}><dt className="flex flex-wrap items-center gap-1"><Kbd>S</Kbd></dt><dd className="m-0 text-muted">Skip for now</dd></div>
        <div className={SHORTCUT_ROW_CLASS}><dt className="flex flex-wrap items-center gap-1"><Kbd>⌘</Kbd>/<Kbd>Ctrl</Kbd> + <Kbd>Enter</Kbd></dt><dd className="m-0 text-muted">Save this row, or apply to marked rows</dd></div>
        <div className={SHORTCUT_ROW_CLASS}><dt className="flex flex-wrap items-center gap-1"><Kbd>?</Kbd></dt><dd className="m-0 text-muted">Open this help</dd></div>
      </dl>
    </Modal>
  );
}
