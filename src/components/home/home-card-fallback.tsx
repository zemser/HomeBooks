import { Card } from "@/components/ui/card";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";

export function HomeCardFallback({ label }: { label: string }) {
  return (
    <Card as="article" aria-busy="true" aria-label={`Loading ${label}`} className="space-y-4">
      <span className="sr-only" role="status">
        Loading {label}…
      </span>
      <div className="flex items-center justify-between gap-3" aria-hidden="true">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3.5 w-60 max-w-full" />
        </div>
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
      <SkeletonText lines={3} />
    </Card>
  );
}
