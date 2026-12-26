"use client";

import type { CSSProperties } from "react";
import { Toaster as SonnerToaster, type ToasterProps } from "sonner";

const toasterStyle = {
  fontFamily: "var(--font-sans)",
  "--normal-bg": "var(--bg-surface)",
  "--normal-text": "var(--text-primary)",
  "--normal-border": "var(--border-default)",
  "--success-bg": "var(--status-positive-bg)",
  "--success-text": "var(--status-positive-text)",
  "--success-border": "var(--status-positive-border)",
  "--warning-bg": "var(--status-warning-bg)",
  "--warning-text": "var(--status-warning-text)",
  "--warning-border": "var(--status-warning-border)",
  "--error-bg": "var(--status-negative-bg)",
  "--error-text": "var(--status-negative-text)",
  "--error-border": "var(--status-negative-border)",
  "--info-bg": "var(--accent-soft)",
  "--info-text": "var(--accent-text)",
  "--info-border": "var(--border-default)",
  "--border-radius": "var(--radius-lg)",
} as CSSProperties;

export function Toaster({ style, toastOptions, ...props }: ToasterProps) {
  return (
    <SonnerToaster
      theme="light"
      position="bottom-right"
      richColors
      closeButton
      style={{ ...toasterStyle, ...style }}
      toastOptions={{
        ...toastOptions,
        style: {
          boxShadow: "var(--shadow-popover)",
          ...toastOptions?.style,
        },
        classNames: {
          description: "text-muted",
          actionButton:
            "bg-accent-primary! text-accent-on-primary! hover:bg-accent-hover!",
          cancelButton: "bg-subtle! text-primary! border border-default",
          closeButton:
            "bg-surface! text-muted! border-default! hover:text-primary!",
          ...toastOptions?.classNames,
        },
      }}
      {...props}
    />
  );
}
