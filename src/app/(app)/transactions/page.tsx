import { Suspense } from "react";

import { ImportPreviewClient } from "@/components/imports/import-preview-client";
import { Card } from "@/components/ui/card";
import { Skeleton, SkeletonTable } from "@/components/ui/skeleton";
import { listSavedImports } from "@/features/imports/persistence";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

async function ImportUpload() {
  const workspaceCurrency = await withCurrentWorkspaceDb(async (context) =>
    context.baseCurrency,
  );

  return (
    <div data-testid="transactions-import-content">
      <ImportPreviewClient mode="upload" workspaceCurrency={workspaceCurrency} />
    </div>
  );
}

async function SavedImportHistory() {
  const { savedImports, workspaceCurrency, currentMemberId } = await withCurrentWorkspaceDb(
    async (context, db) => ({
      savedImports: await listSavedImports(context, { type: "bank" }, db),
      workspaceCurrency: context.baseCurrency,
      currentMemberId: context.memberId,
    }),
  );

  return (
    <div data-testid="transactions-import-history">
      <ImportPreviewClient
        mode="history"
        savedImports={savedImports}
        workspaceCurrency={workspaceCurrency}
        currentMemberId={currentMemberId}
      />
    </div>
  );
}

function ImportUploadFallback() {
  return (
    <Card as="div" className="flex flex-col gap-4" aria-busy="true">
      <span className="sr-only" role="status">Loading bank statement upload…</span>
      <div className="space-y-2" aria-hidden="true">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-3.5 w-64 max-w-full" />
      </div>
      <Skeleton className="h-40 w-full rounded-xl" />
    </Card>
  );
}

function SavedImportHistoryFallback() {
  return (
    <Card as="div" className="flex flex-col gap-4" aria-busy="true">
      <span className="sr-only" role="status">Loading saved bank statements…</span>
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="h-5 w-52" />
        <Skeleton className="h-8 w-56 max-w-full rounded-lg" />
      </div>
      <SkeletonTable rows={3} columns={4} className="shadow-none" />
    </Card>
  );
}

export default function TransactionsImportPage() {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<ImportUploadFallback />}>
        <ImportUpload />
      </Suspense>
      <Suspense fallback={<SavedImportHistoryFallback />}>
        <SavedImportHistory />
      </Suspense>
    </div>
  );
}
