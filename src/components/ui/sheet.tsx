"use client";

import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Modal as AriaModal, ModalOverlay } from "react-aria-components/Modal";

import { cn } from "@/lib/cn";

export type SheetSize = "md" | "lg";

const SHEET_SIZE_CLASSES: Record<SheetSize, string> = {
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
};

export type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: SheetSize;
  isDismissable?: boolean;
  unpadded?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
};

export function Sheet({
  open,
  onClose,
  title,
  description,
  size = "md",
  isDismissable = true,
  unpadded = false,
  children,
  footer,
  className,
}: SheetProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <ModalOverlay
      isOpen={open}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={!isDismissable}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-end bg-primary/40 backdrop-blur-[2px] sm:items-stretch"
    >
      <AriaModal
        className={cn(
          "mt-auto flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-default bg-surface shadow-popover outline-none sm:mt-0 sm:ml-auto sm:h-full sm:max-h-none sm:rounded-none sm:rounded-l-2xl sm:border-y-0 sm:border-r-0",
          SHEET_SIZE_CLASSES[size],
          className,
        )}
      >
        <Dialog
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          className="flex min-h-0 flex-1 flex-col outline-none"
        >
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-default px-6 py-4">
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-lg font-semibold leading-snug text-primary"
              >
                {title}
              </h2>
              {description ? (
                <p id={descriptionId} className="mt-1 text-sm text-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => {
                if (isDismissable) onClose();
              }}
              disabled={!isDismissable}
              aria-label="Close"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-primary outline-none focus-visible:ring-2 focus-visible:ring-accent-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {unpadded ? children : <SheetBody>{children}</SheetBody>}
          {footer ? <SheetFooter>{footer}</SheetFooter> : null}
        </Dialog>
      </AriaModal>
    </ModalOverlay>
  );
}

export type SheetBodyProps = {
  children: ReactNode;
  className?: string;
};

export function SheetBody({ children, className }: SheetBodyProps) {
  return (
    <div
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export type SheetFooterProps = {
  children: ReactNode;
  className?: string;
};

export function SheetFooter({ children, className }: SheetFooterProps) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-default bg-subtle/40 px-6 py-4",
        className,
      )}
    >
      {children}
    </div>
  );
}
