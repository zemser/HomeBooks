"use client";

import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";

import { cn } from "@/lib/cn";

export type DropzoneProps = {
  accept?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  isBusy?: boolean;
  fileName?: string | null;
  title?: string;
  description?: string;
  ariaLabel?: string;
  onFileSelect?: (file: File) => void;
  inputKey?: string | number;
  className?: string;
};

export function Dropzone({
  accept,
  name,
  required = false,
  disabled = false,
  isBusy = false,
  fileName = null,
  title = "Drop a file here or click to browse",
  description,
  ariaLabel,
  onFileSelect,
  inputKey,
  className,
}: DropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  const isDisabled = disabled || isBusy;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file && !isDisabled) {
      onFileSelect?.(file);
    }
  }

  function handleDragEnter(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    if (isDisabled) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    if (isDisabled) return;
    event.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (isDisabled) return;

    const file = event.dataTransfer.files?.[0];
    if (!file) return;

    if (inputRef.current && typeof DataTransfer !== "undefined") {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      inputRef.current.files = transfer.files;
    }

    onFileSelect?.(file);
  }

  return (
    <label
      htmlFor={inputId}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      aria-busy={isBusy || undefined}
      className={cn(
        "group relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-strong bg-subtle/40 px-6 py-8 text-center transition-colors focus-within:border-accent-primary focus-within:ring-2 focus-within:ring-accent-primary focus-within:ring-offset-2 focus-within:ring-offset-surface",
        isDisabled
          ? "cursor-not-allowed opacity-60"
          : "cursor-pointer hover:border-accent-primary hover:bg-accent-soft/30",
        isDragging && !isDisabled && "border-accent-primary bg-accent-soft/60",
        className,
      )}
    >
      <input
        key={inputKey}
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        name={name}
        required={required}
        disabled={isDisabled}
        aria-label={ariaLabel ?? title}
        onChange={handleChange}
        className="sr-only"
      />

      <span
        className={cn(
          "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-default bg-surface text-muted shadow-card transition-colors",
          (isDragging || Boolean(fileName) || isBusy) &&
            "border-accent-primary/30 bg-accent-soft text-accent-primary",
        )}
        aria-hidden="true"
      >
        {isBusy ? (
          <Loader2 className="h-5 w-5 motion-safe:animate-spin" />
        ) : fileName ? (
          <FileSpreadsheet className="h-5 w-5" />
        ) : (
          <Upload className="h-5 w-5" />
        )}
      </span>

      <div aria-live="polite" className="space-y-1">
        <p className="text-sm font-medium text-primary">
          {isBusy
            ? "Processing file..."
            : fileName
              ? fileName
              : title}
        </p>
        {description ? (
          <p className="text-xs text-muted">{description}</p>
        ) : null}
      </div>
    </label>
  );
}
