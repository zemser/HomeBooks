import { Loader2 } from "lucide-react";

import { Card } from "@/components/ui/card";
import {
  Skeleton,
  SkeletonKpiGrid,
  SkeletonText,
} from "@/components/ui/skeleton";

export function RouteDataFallback({
  label,
  testId,
  presentation = "card",
}: {
  label: string;
  testId?: string;
  presentation?: "card" | "spinner";
}) {
  if (presentation === "spinner") {
    return (
      <div
        className="flex min-h-40 items-center justify-center py-8"
        role="status"
        aria-busy="true"
        data-testid={testId}
      >
        <Loader2
          className="h-5 w-5 text-accent-primary motion-safe:animate-spin"
          aria-hidden="true"
        />
        <span className="sr-only">Loading {label}</span>
      </div>
    );
  }

  return (
    <Card
      aria-busy="true"
      aria-label={`Loading ${label}`}
      data-testid={testId}
      className="space-y-5"
    >
      <span className="sr-only" role="status">
        Loading {label}…
      </span>
      <div className="space-y-2" aria-hidden="true">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3.5 w-64 max-w-full" />
      </div>
      <SkeletonKpiGrid count={3} className="lg:grid-cols-3" />
      <SkeletonText lines={2} />
    </Card>
  );
}
