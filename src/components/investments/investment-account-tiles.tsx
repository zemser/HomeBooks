"use client";

import { Upload } from "lucide-react";
import { useState, type DragEvent } from "react";

import {
  changeTone,
  formatDaysAgo,
  formatPercent,
  formatSignedMoney,
  formatSignedPercent,
  formatSnapshotDate,
} from "@/components/investments/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MoneyAmount } from "@/components/ui/money-amount";
import {
  buildInvestmentAccountMetrics,
  daysSinceSnapshot,
  isInvestmentAccountStale,
} from "@/features/investments/holdings-table";
import type { InvestmentAccountHoldingsSnapshot } from "@/features/investments/types";
import { cn } from "@/lib/cn";

type InvestmentAccountTilesProps = {
  accounts: InvestmentAccountHoldingsSnapshot[];
  totalMarketValue: number;
  showOwner: boolean;
  workspaceCurrency: string;
  highlightedAccountId: string | null;
  onViewHoldings: (accountId: string) => void;
  onUpdate: (account: InvestmentAccountHoldingsSnapshot | null, file: File | null) => void;
};

function droppedFile(event: DragEvent) {
  return event.dataTransfer.files?.[0] ?? null;
}

function useFileDrop(onFile: (file: File) => void) {
  const [isOver, setIsOver] = useState(false);

  return {
    isOver,
    handlers: {
      onDragEnter: (event: DragEvent) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          setIsOver(true);
        }
      },
      onDragOver: (event: DragEvent) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsOver(false);
        }
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        setIsOver(false);
        const file = droppedFile(event);
        if (file) {
          onFile(file);
        }
      },
    },
  };
}

function AccountTile({
  account,
  totalMarketValue,
  showShare,
  showOwner,
  workspaceCurrency,
  isHighlighted,
  onViewHoldings,
  onUpdate,
}: {
  account: InvestmentAccountHoldingsSnapshot;
  totalMarketValue: number;
  showShare: boolean;
  showOwner: boolean;
  workspaceCurrency: string;
  isHighlighted: boolean;
  onViewHoldings: InvestmentAccountTilesProps["onViewHoldings"];
  onUpdate: InvestmentAccountTilesProps["onUpdate"];
}) {
  const { isOver, handlers } = useFileDrop((file) => onUpdate(account, file));
  const today = new Date();
  const days = daysSinceSnapshot(account.snapshotDate, today);
  const isStale = isInvestmentAccountStale(account.snapshotDate, today);
  const metrics = buildInvestmentAccountMetrics(account, totalMarketValue);

  return (
    <Card
      as="article"
      padding="sm"
      className={cn(
        "relative grid min-h-[11.5rem] content-between gap-4 transition-colors",
        isOver && "border-dashed border-accent-primary bg-accent-soft/60",
        isHighlighted && "motion-safe:animate-row-saved",
      )}
      data-testid="investment-account-tile"
      {...handlers}
    >
      <header className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-[0.06em] text-caption" dir="auto">
            {showOwner ? `${account.ownerDisplayName ?? "Unassigned"} · ` : ""}
            {account.sourceName ?? "Investments"}
          </span>
          {showShare && metrics.portfolioSharePct !== null ? (
            <span className="text-xs font-semibold tabular-nums-lining text-muted">
              <span className="sr-only">Share of portfolio </span>
              {formatPercent(metrics.portfolioSharePct)}
            </span>
          ) : null}
        </div>
        <h3 className="text-base font-semibold text-primary [overflow-wrap:anywhere]" dir="auto">
          {account.accountDisplayName}
        </h3>
      </header>

      <div className="grid gap-1">
        <MoneyAmount amount={account.totalMarketValue} currency={workspaceCurrency} size="xl" />
        {metrics.totalGainLoss !== null ? (
          <span className={cn("text-sm tabular-nums-lining", changeTone(metrics.totalGainLoss))}>
            {formatSignedMoney(metrics.totalGainLoss, workspaceCurrency)}
            {metrics.totalGainLossPct !== null
              ? ` (${formatSignedPercent(metrics.totalGainLossPct)})`
              : ""}
          </span>
        ) : null}
        {metrics.changeSincePrevious !== null ? (
          <span className={cn("text-xs tabular-nums-lining", changeTone(metrics.changeSincePrevious))}>
            {formatSignedMoney(metrics.changeSincePrevious, workspaceCurrency)} since{" "}
            {formatSnapshotDate(account.previousSnapshotDate)}
          </span>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-snug text-muted">
          {isStale ? <Badge tone="warning" size="sm" dot>Needs an update</Badge> : null}
          <span>
            {account.holdingCount} {account.holdingCount === 1 ? "position" : "positions"} ·{" "}
            {formatSnapshotDate(account.snapshotDate)}
            {days !== null ? ` · ${formatDaysAgo(days)}` : ""}
          </span>
        </span>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => onViewHoldings(account.accountId)}>
            Holdings
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onUpdate(account, null)}>
            Update
          </Button>
        </div>
      </footer>

      {isOver ? (
        <span className="pointer-events-none absolute inset-0 grid place-items-center rounded-[inherit] bg-accent-soft/90 font-semibold text-accent-primary">
          Drop to update this account
        </span>
      ) : null}
    </Card>
  );
}

function AddAccountTile({ onUpdate, isOnly }: { onUpdate: InvestmentAccountTilesProps["onUpdate"]; isOnly: boolean }) {
  const { isOver, handlers } = useFileDrop((file) => onUpdate(null, file));

  return (
    <button
      type="button"
      className={cn(
        "flex min-h-[11.5rem] cursor-pointer flex-col justify-center gap-1.5 rounded-xl border-2 border-dashed border-strong bg-subtle/40 p-4 text-start transition-colors hover:border-accent-primary hover:bg-accent-soft/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas motion-safe:active:scale-[0.98]",
        isOver && "border-accent-primary bg-accent-soft/60",
        isOnly && "col-span-full min-h-52 items-center text-center",
      )}
      onClick={() => onUpdate(null, null)}
      {...handlers}
    >
      <span
        className="mb-1 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-default bg-surface text-muted shadow-card"
        aria-hidden="true"
      >
        <Upload className="h-5 w-5" />
      </span>
      <strong className={cn("font-semibold text-primary", isOnly ? "text-lg" : "text-sm")}>
        {isOnly ? "Add your first investment export" : "Add account"}
      </strong>
      <span className="text-sm text-muted">
        {isOnly
          ? "Upload an Excellence or bank portfolio export, or drop the Excel file here."
          : "Drop an export here or choose a file."}
      </span>
    </button>
  );
}

export function InvestmentAccountTiles({
  accounts,
  totalMarketValue,
  showOwner,
  workspaceCurrency,
  highlightedAccountId,
  onViewHoldings,
  onUpdate,
}: InvestmentAccountTilesProps) {
  const sortedAccounts = [...accounts].sort(
    (left, right) =>
      (left.ownerDisplayName ?? "").localeCompare(right.ownerDisplayName ?? "")
      || right.totalMarketValue - left.totalMarketValue,
  );
  const showShare = sortedAccounts.length > 1;

  return (
    <section className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4" aria-label="Accounts">
      {sortedAccounts.map((account) => (
        <AccountTile
          key={account.accountId}
          account={account}
          totalMarketValue={totalMarketValue}
          showShare={showShare}
          showOwner={showOwner}
          workspaceCurrency={workspaceCurrency}
          isHighlighted={account.accountId === highlightedAccountId}
          onViewHoldings={onViewHoldings}
          onUpdate={onUpdate}
        />
      ))}
      <AddAccountTile onUpdate={onUpdate} isOnly={accounts.length === 0} />
    </section>
  );
}
