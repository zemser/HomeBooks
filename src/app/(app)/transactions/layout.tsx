import { Suspense } from "react";

import { ReviewQueueBadge } from "@/components/app-shell/review-queue-badge";
import { TransactionsPageFrame } from "@/components/transactions/transactions-page-frame";
import { TransactionsWorkflowNav } from "@/components/transactions/transactions-workflow-nav";
import { PageHeader } from "@/components/ui/page-header";

export default function TransactionsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <main>
      <TransactionsPageFrame>
        <PageHeader
          testId="transactions-shell"
          title="Transactions"
          className="min-w-0 flex-[0_1_auto]"
        />

        <TransactionsWorkflowNav
          reviewBadge={(
            <Suspense fallback={null}>
              <ReviewQueueBadge />
            </Suspense>
          )}
        />

        {children}
      </TransactionsPageFrame>
    </main>
  );
}
