import { io } from "next/cache";
import { ArrowRight, LineChart } from "lucide-react";

import { formatSnapshotDate } from "@/components/investments/format";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardAction, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiCard } from "@/components/ui/kpi-card";
import { MoneyAmount } from "@/components/ui/money-amount";
import { StatusBanner } from "@/components/ui/status-banner";
import { getWorkspaceHomeInvestmentSnapshot } from "@/features/home/service";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";

function describeStaleAccounts(staleAccountCount: number) {
  return staleAccountCount === 1
    ? "1 account hasn't been updated in over 45 days."
    : `${staleAccountCount} accounts haven't been updated in over 45 days.`;
}

function PortfolioFigure({
  label,
  amount,
  currency,
  unavailableText,
}: {
  label: string;
  amount: number | null;
  currency: string;
  unavailableText: string;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="text-sm font-semibold">
        {amount === null ? (
          <span className="font-normal text-muted">{unavailableText}</span>
        ) : (
          <MoneyAmount
            amount={amount}
            currency={currency}
            tone="auto"
            signDisplay="exceptZero"
          />
        )}
      </dd>
    </div>
  );
}

export async function HomePortfolioCard() {
  await io();
  const snapshot = await withCurrentWorkspaceDb((context, db) =>
    getWorkspaceHomeInvestmentSnapshot(context, db),
  );
  const { summary, workspaceCurrency, staleAccountCount } = snapshot;

  return (
    <Card as="article" className="flex flex-col gap-4" data-testid="home-portfolio-card">
      <CardHeader>
        <CardTitle as="h3">Portfolio</CardTitle>
        <CardAction>
          <ButtonLink variant="ghost" size="sm" href="/investments">
            Open investments
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </CardAction>
      </CardHeader>

      {snapshot.accountCount === 0 ? (
        <EmptyState
          variant="plain"
          headingLevel="h3"
          className="py-6"
          icon={<LineChart />}
          title="No investment snapshot yet"
          description="Upload a brokerage or pension export to see your portfolio here."
          actions={
            <ButtonLink href="/investments" variant="secondary" size="sm">
              Go to investments
            </ButtonLink>
          }
        />
      ) : (
        <>
          <KpiCard
            tier="secondary"
            label="Total value"
            amount={summary.totalMarketValue}
            currency={workspaceCurrency}
            data-testid="home-portfolio-total"
            subtitle={
              summary.singleSnapshotDate
                ? `as of ${formatSnapshotDate(summary.singleSnapshotDate)}`
                : "latest export per account"
            }
          />
          <dl className="grid grid-cols-2 gap-3">
            <PortfolioFigure
              label="Gain/loss"
              amount={summary.totalGainLoss}
              currency={workspaceCurrency}
              unavailableText="Not in export"
            />
            <PortfolioFigure
              label="Since previous export"
              amount={summary.changeSincePrevious}
              currency={workspaceCurrency}
              unavailableText="No earlier export"
            />
          </dl>
          {staleAccountCount > 0 ? (
            <StatusBanner
              tone="warning"
              role="note"
              action={
                <ButtonLink href="/investments?view=accounts" variant="secondary" size="sm">
                  Review accounts
                </ButtonLink>
              }
            >
              {describeStaleAccounts(staleAccountCount)}
            </StatusBanner>
          ) : null}
        </>
      )}
    </Card>
  );
}
