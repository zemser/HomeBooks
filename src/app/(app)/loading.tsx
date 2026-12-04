import { Card } from "@/components/ui/card";
import {
  Skeleton,
  SkeletonKpiGrid,
  SkeletonText,
} from "@/components/ui/skeleton";

export default function AppLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading page"
      data-testid="route-loading-shell"
    >
      <span className="sr-only" role="status">
        Loading workspace…
      </span>
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>

        <SkeletonKpiGrid count={3} className="lg:grid-cols-3" />

        <Card className="space-y-4">
          <div
            className="flex items-center justify-between gap-3"
            aria-hidden="true"
          >
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-24" />
          </div>
          <SkeletonText lines={4} />
        </Card>
      </div>
    </main>
  );
}
