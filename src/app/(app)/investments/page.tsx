import { Suspense } from "react";

import { InvestmentsPageClient } from "@/components/investments/investments-page-client";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton, SkeletonChart, SkeletonKpiGrid, SkeletonTable } from "@/components/ui/skeleton";
import { listInvestmentAccountHoldings } from "@/features/investments/persistence";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";
import { listWorkspaceMembersForSettings } from "@/features/workspaces/members";

async function Investments() {
  const { members, accountHoldings, currentMemberId, workspaceCurrency } =
    await withCurrentWorkspaceDb(async (context, db) => {
      const [members, accountHoldings] = await Promise.all([
        listWorkspaceMembersForSettings(context, db),
        listInvestmentAccountHoldings(context, db),
      ]);

      return {
        members,
        accountHoldings,
        currentMemberId: context.memberId,
        workspaceCurrency: context.baseCurrency,
      };
    });

  return (
    <div data-testid="investments-content">
      <InvestmentsPageClient
        initialAccounts={accountHoldings}
        members={members}
        currentMemberId={currentMemberId}
        workspaceCurrency={workspaceCurrency}
      />
    </div>
  );
}

function InvestmentsContentFallback() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only" role="status">Loading Investments…</span>
      <SkeletonKpiGrid count={4} />
      <Skeleton className="h-10 w-full rounded-lg" aria-hidden="true" />
      <div className="grid items-start gap-4 min-[821px]:grid-cols-2" aria-hidden="true">
        <SkeletonChart heightClass="h-52" />
        <SkeletonTable rows={4} columns={3} />
      </div>
    </div>
  );
}

export default function InvestmentsPage() {
  return (
    <main>
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          testId="investments-shell"
          eyebrow="Investments · Beta"
          title="Investments"
          description="Your accounts at their latest export. Upload a newer export whenever you want to refresh one."
        />

        <Suspense fallback={<InvestmentsContentFallback />}>
          <Investments />
        </Suspense>
      </div>
    </main>
  );
}
