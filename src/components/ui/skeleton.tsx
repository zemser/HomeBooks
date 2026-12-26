import type * as React from "react";

import { cn } from "@/lib/cn";

export type SkeletonProps = React.HTMLAttributes<HTMLDivElement>;

export function Skeleton({
  className,
  ...props
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("motion-safe:animate-pulse rounded-md bg-subtle", className)}
      {...props}
    />
  );
}

export interface SkeletonTextProps
  extends React.HTMLAttributes<HTMLDivElement> {
  lines?: number;
}

export function SkeletonText({
  lines = 3,
  className,
  ...props
}: SkeletonTextProps) {
  return (
    <div aria-hidden="true" className={cn("grid gap-2", className)} {...props}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className={cn(
            "h-3.5",
            lines > 1 && index === lines - 1 ? "w-3/4" : "w-full",
          )}
        />
      ))}
    </div>
  );
}

export interface SkeletonKpiGridProps
  extends React.HTMLAttributes<HTMLDivElement> {
  count?: number;
}

export function SkeletonKpiGrid({
  count = 4,
  className,
  ...props
}: SkeletonKpiGridProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "grid gap-4 sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
      {...props}
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="rounded-xl border border-default bg-surface p-5 shadow-card"
        >
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="mt-3 h-7 w-32" />
          <Skeleton className="mt-2.5 h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

export interface SkeletonTableProps
  extends React.HTMLAttributes<HTMLDivElement> {
  rows?: number;
  columns?: number;
}

export function SkeletonTable({
  rows = 5,
  columns = 4,
  className,
  ...props
}: SkeletonTableProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "overflow-hidden rounded-xl border border-default bg-surface shadow-card",
        className,
      )}
      {...props}
    >
      <div
        className="grid gap-4 border-b border-default bg-subtle/60 px-5 py-3"
        style={{
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: columns }, (_, col) => (
          <Skeleton key={col} className="h-3.5 w-20" />
        ))}
      </div>
      <div className="divide-y divide-default">
        {Array.from({ length: rows }, (_, row) => (
          <div
            key={row}
            className="grid items-center gap-4 px-5 py-3.5"
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: columns }, (_, col) => (
              <Skeleton
                key={col}
                className={cn("h-4", col === 0 ? "w-4/5" : "w-3/5")}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export interface SkeletonChartProps
  extends React.HTMLAttributes<HTMLDivElement> {
  heightClass?: string;
}

export function SkeletonChart({
  heightClass = "h-64",
  className,
  ...props
}: SkeletonChartProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-xl border border-default bg-surface p-5 shadow-card",
        className,
      )}
      {...props}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-3.5 w-20" />
      </div>
      <Skeleton className={cn("w-full rounded-lg", heightClass)} />
    </div>
  );
}
