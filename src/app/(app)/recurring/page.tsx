import { Suspense } from "react";

import { RouteDataFallback } from "@/components/app-shell/route-data-fallback";
import { RecurringPageClient } from "@/components/recurring/recurring-page-client";
import { PageHeader } from "@/components/ui/page-header";
import { getRecurringPageData } from "@/features/recurring/service";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

async function RecurringData() {
  const data = await withCurrentWorkspaceDb((context, db) =>
    getRecurringPageData(context, undefined, db),
  );

  return (
    <div data-testid="recurring-content">
      <RecurringPageClient initialData={data} />
    </div>
  );
}

export default function RecurringPage() {
  return (
    <main>
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          testId="recurring-shell"
          eyebrow="Recurring"
          title="Recurring rules"
          description="Create and update repeating rent, salary, or other monthly amounts."
        />

        <Suspense fallback={<RouteDataFallback label="Recurring rules" />}>
          <RecurringData />
        </Suspense>
      </div>
    </main>
  );
}
