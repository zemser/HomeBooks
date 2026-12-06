import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/cn";

export type DataTableProps = ComponentPropsWithoutRef<"div"> & {
  tableClassName?: string;
  minWidthClassName?: string;
  maxHeightClassName?: string;
  borderless?: boolean;
  ariaLabel?: string;
};

export function DataTable({
  children,
  className,
  tableClassName,
  minWidthClassName,
  maxHeightClassName,
  borderless = false,
  ariaLabel,
  ...props
}: DataTableProps) {
  return (
    <div
      {...props}
      className={cn(
        "w-full min-w-0 overflow-x-auto",
        maxHeightClassName && ["overflow-y-auto", maxHeightClassName],
        !borderless && "rounded-xl border border-default bg-surface shadow-card",
        className,
      )}
    >
      <table
        aria-label={ariaLabel}
        className={cn(
          "w-full border-collapse text-start text-sm",
          minWidthClassName,
          tableClassName,
        )}
      >
        {children}
      </table>
    </div>
  );
}

export type DataTableHeaderProps = ComponentPropsWithoutRef<"thead"> & {
  stickyHeader?: boolean;
};

export function DataTableHeader({
  stickyHeader = false,
  className,
  ...props
}: DataTableHeaderProps) {
  return (
    <thead
      {...props}
      className={cn(
        "border-b border-default bg-subtle/70 text-xs font-medium text-muted",
        stickyHeader &&
          "sticky top-0 z-10 border-b-0 bg-subtle [&_th]:bg-subtle [&_th]:shadow-[inset_0_-1px_0_var(--border-default)]",
        className,
      )}
    />
  );
}

export type DataTableBodyProps = ComponentPropsWithoutRef<"tbody">;

export function DataTableBody({ className, ...props }: DataTableBodyProps) {
  return (
    <tbody {...props} className={cn("bg-surface text-primary", className)} />
  );
}

export type DataTableRowProps = ComponentPropsWithoutRef<"tr"> & {
  interactive?: boolean;
  selected?: boolean;
};

export function DataTableRow({
  interactive = false,
  selected = false,
  className,
  ...props
}: DataTableRowProps) {
  return (
    <tr
      data-selected={selected || undefined}
      {...props}
      className={cn(
        "border-b border-default last:border-b-0",
        interactive && "transition-colors hover:bg-subtle/60",
        selected && "bg-accent-soft/50",
        className,
      )}
    />
  );
}

export type DataTableHeadProps = ComponentPropsWithoutRef<"th"> & {
  numeric?: boolean;
};

export function DataTableHead({
  numeric = false,
  scope = "col",
  className,
  ...props
}: DataTableHeadProps) {
  return (
    <th
      {...props}
      scope={scope}
      className={cn(
        "whitespace-nowrap px-4 py-3 text-xs font-semibold tracking-wide text-muted",
        numeric && "text-right tabular-nums-lining",
        className,
      )}
    />
  );
}

export type DataTableCellProps = ComponentPropsWithoutRef<"td"> & {
  numeric?: boolean;
};

export function DataTableCell({
  numeric = false,
  className,
  ...props
}: DataTableCellProps) {
  return (
    <td
      {...props}
      className={cn(
        "px-4 py-3 align-middle text-primary",
        numeric && "text-right tabular-nums-lining",
        className,
      )}
    />
  );
}

export type DataTableEmptyRowProps = {
  colSpan: number;
  children: ReactNode;
  className?: string;
};

export function DataTableEmptyRow({
  colSpan,
  children,
  className,
}: DataTableEmptyRowProps) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        className={cn("px-4 py-10 text-center text-sm text-muted", className)}
      >
        {children}
      </td>
    </tr>
  );
}
