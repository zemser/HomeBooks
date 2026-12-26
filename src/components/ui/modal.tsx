"use client";

import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Dialog } from "react-aria-components/Dialog";
import { Modal as AriaModal, ModalOverlay } from "react-aria-components/Modal";

import { cn } from "@/lib/cn";

export type ModalSize = "sm" | "md" | "lg";

const MODAL_SIZE_CLASSES: Record<ModalSize, string> = {
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
};

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: ModalSize;
  isDismissable?: boolean;
  isOutsideDismissable?: boolean;
  allowOverflow?: boolean;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = "md",
  isDismissable = true,
  isOutsideDismissable = isDismissable,
  allowOverflow = false,
  children,
  footer,
  className,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const hasBody = children !== undefined && children !== null && children !== false;

  return (
    <ModalOverlay
      isOpen={open}
      isDismissable={isDismissable && isOutsideDismissable}
      isKeyboardDismissDisabled={!isDismissable}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-primary/40 p-4 backdrop-blur-[2px]"
    >
      <AriaModal
        className={cn(
          "w-full rounded-2xl border border-default bg-surface shadow-popover outline-none",
          MODAL_SIZE_CLASSES[size],
          allowOverflow
            ? "overflow-visible"
            : "flex max-h-[90dvh] flex-col overflow-hidden",
          className,
        )}
      >
        <Dialog
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          className={cn(
            "flex flex-col outline-none",
            !allowOverflow && "min-h-0 flex-1",
          )}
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

          {hasBody ? (
            <div
              className={cn(
                "px-6 py-5",
                allowOverflow
                  ? "overflow-visible"
                  : "min-h-0 flex-1 overflow-y-auto overscroll-contain",
              )}
            >
              {children}
            </div>
          ) : null}

          {footer ? <ModalFooter>{footer}</ModalFooter> : null}
        </Dialog>
      </AriaModal>
    </ModalOverlay>
  );
}

export type ModalFooterProps = {
  children: ReactNode;
  className?: string;
};

export function ModalFooter({ children, className }: ModalFooterProps) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-end gap-2 rounded-b-2xl border-t border-default bg-subtle/40 px-6 py-4",
        className,
      )}
    >
      {children}
    </div>
  );
}
