import { Suspense } from "react";

import { RouteDataFallback } from "@/components/app-shell/route-data-fallback";
import { SharedSettlementsPageClient } from "@/components/shared-settlements/shared-settlements-page-client";
import { PageHeader } from "@/components/ui/page-header";
import { getSharedSettlementsPageData } from "@/features/shared-settlements/service";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

async function SettlementsData() {
  const data = await withCurrentWorkspaceDb((context, db) =>
    getSharedSettlementsPageData(context, db),
  );

  return (
    <div data-testid="settlements-content">
      <SharedSettlementsPageClient initialData={data} />
    </div>
  );
}

export default function SettlementsPage() {
  return (
    <main>
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          testId="settlements-shell"
          eyebrow="Settlements"
          title="Shared balances"
          description="Confirm who paid and how shared expenses should be split."
        />

        <Suspense fallback={<RouteDataFallback label="Shared balances" />}>
          <SettlementsData />
        </Suspense>
      </div>
    </main>
  );
}
