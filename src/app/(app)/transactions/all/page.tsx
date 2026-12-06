import { Suspense } from "react";

import { ExpensesPageClient } from "@/components/expenses/expenses-page-client";
import { Card } from "@/components/ui/card";
import { Skeleton, SkeletonTable } from "@/components/ui/skeleton";
import { parseHistoryQuery } from "@/features/expenses/history-query";
import { listHistoryPage } from "@/features/expenses/history";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

type AllTransactionsPageProps = {
  searchParams: Promise<{
    [key: string]: string | string[] | undefined;
  }>;
};

async function TransactionHistory({ searchParams }: AllTransactionsPageProps) {
  const params = await searchParams;
  const urlParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (typeof value === "string") urlParams.set(key, value);
  });
  const parsedQuery = parseHistoryQuery(urlParams);
  const initialData = await withCurrentWorkspaceDb((context, db) =>
    listHistoryPage(context, parsedQuery, db),
  );

  return (
    <div className="flex flex-col gap-6" data-testid="transactions-all-content">
      <ExpensesPageClient initialData={initialData} />
    </div>
  );
}

function HistoryFallback() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only" role="status">Loading History…</span>
      <Card as="div" className="grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="flex flex-col gap-2" key={index}>
            <Skeleton className="h-7 w-12" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        ))}
      </Card>
      <Skeleton className="h-10 w-72 max-w-full rounded-lg" />
      <Card as="div" className="flex flex-col gap-4" aria-hidden="true">
        <div className="space-y-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3.5 w-80 max-w-full" />
        </div>
        <SkeletonTable rows={5} columns={5} className="shadow-none" />
      </Card>
    </div>
  );
}

export default function AllTransactionsPage({ searchParams }: AllTransactionsPageProps) {
  return (
    <Suspense fallback={<HistoryFallback />}>
      <TransactionHistory searchParams={searchParams} />
    </Suspense>
  );
}
