"use client";

import { useState, type DragEvent } from "react";

import {
  changeTone,
  formatDaysAgo,
  formatPercent,
  formatSignedMoney,
  formatSignedPercent,
  formatSnapshotDate,
} from "@/components/investments/format";
import {
  INVESTMENT_ACCOUNT_STALE_AFTER_DAYS,
  buildInvestmentAccountMetrics,
  daysSinceSnapshot,
} from "@/features/investments/holdings-table";
import type { InvestmentAccountHoldingsSnapshot } from "@/features/investments/types";
import { formatMoneyWithCurrency } from "@/lib/money/format";

type InvestmentAccountTilesProps = {
  accounts: InvestmentAccountHoldingsSnapshot[];
  totalMarketValue: number;
  showOwner: boolean;
  workspaceCurrency: string;
  highlightedAccountId: string | null;
  selectedAccountId: string | null;
  onSelectAccount: (accountId: string | null) => void;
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
  canFilterByAccount,
  showOwner,
  workspaceCurrency,
  isHighlighted,
  isSelected,
  onSelectAccount,
  onUpdate,
}: {
  account: InvestmentAccountHoldingsSnapshot;
  totalMarketValue: number;
  canFilterByAccount: boolean;
  showOwner: boolean;
  workspaceCurrency: string;
  isHighlighted: boolean;
  isSelected: boolean;
  onSelectAccount: InvestmentAccountTilesProps["onSelectAccount"];
  onUpdate: InvestmentAccountTilesProps["onUpdate"];
}) {
  const { isOver, handlers } = useFileDrop((file) => onUpdate(account, file));
  const days = daysSinceSnapshot(account.snapshotDate, new Date());
  const isStale = days !== null && days > INVESTMENT_ACCOUNT_STALE_AFTER_DAYS;
  const metrics = buildInvestmentAccountMetrics(account, totalMarketValue);

  return (
    <article
      className={`investment-account-tile${isOver ? " is-drop-target" : ""}${isHighlighted ? " is-just-updated" : ""}${isSelected ? " is-selected" : ""}`}
      data-testid="investment-account-tile"
      {...handlers}
    >
      <header>
        <div className="investment-account-header-row">
          <span className="eyebrow">
            {showOwner ? `${account.ownerDisplayName ?? "Unassigned"} · ` : ""}
            {account.sourceName ?? "Investments"}
          </span>
          {canFilterByAccount && metrics.portfolioSharePct !== null ? (
            <span className="investment-account-share" aria-label="Share of portfolio">
              {formatPercent(metrics.portfolioSharePct)}
            </span>
          ) : null}
        </div>
        <h3 dir="auto">{account.accountDisplayName}</h3>
      </header>

      <div className="investment-account-value">
        <strong>{formatMoneyWithCurrency(account.totalMarketValue, workspaceCurrency)}</strong>
        {metrics.totalGainLoss !== null ? (
          <span className={changeTone(metrics.totalGainLoss)}>
            {formatSignedMoney(metrics.totalGainLoss, workspaceCurrency)}
            {metrics.totalGainLossPct !== null
              ? ` (${formatSignedPercent(metrics.totalGainLossPct)})`
              : ""}
          </span>
        ) : null}
        {metrics.changeSincePrevious !== null ? (
          <span className={`investment-account-delta ${changeTone(metrics.changeSincePrevious)}`}>
            {formatSignedMoney(metrics.changeSincePrevious, workspaceCurrency)} since{" "}
            {formatSnapshotDate(account.previousSnapshotDate)}
          </span>
        ) : null}
      </div>

      <footer>
        <span className={`investment-freshness${isStale ? " is-stale" : ""}`}>
          {account.holdingCount} {account.holdingCount === 1 ? "position" : "positions"} ·{" "}
          {isStale ? "Needs an update · " : ""}
          {formatSnapshotDate(account.snapshotDate)}
          {days !== null ? ` · ${formatDaysAgo(days)}` : ""}
        </span>
        <div className="investment-account-actions">
          {canFilterByAccount ? (
            <button
              className="statement-filter investment-account-filter"
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectAccount(isSelected ? null : account.accountId)}
            >
              {isSelected ? "Filtered" : "Filter"}
            </button>
          ) : null}
          <button
            className="button button-secondary button-compact"
            type="button"
            onClick={() => onUpdate(account, null)}
          >
            Update
          </button>
        </div>
      </footer>

      {isOver ? <span className="investment-drop-hint">Drop to update this account</span> : null}
    </article>
  );
}

function AddAccountTile({ onUpdate, isOnly }: { onUpdate: InvestmentAccountTilesProps["onUpdate"]; isOnly: boolean }) {
  const { isOver, handlers } = useFileDrop((file) => onUpdate(null, file));

  return (
    <button
      type="button"
      className={`investment-account-tile investment-add-tile${isOver ? " is-drop-target" : ""}${isOnly ? " is-only" : ""}`}
      onClick={() => onUpdate(null, null)}
      {...handlers}
    >
      <strong>{isOnly ? "Add your first investment export" : "Add account"}</strong>
      <span className="muted-text">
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
  selectedAccountId,
  onSelectAccount,
  onUpdate,
}: InvestmentAccountTilesProps) {
  const sortedAccounts = [...accounts].sort(
    (left, right) =>
      (left.ownerDisplayName ?? "").localeCompare(right.ownerDisplayName ?? "")
      || right.totalMarketValue - left.totalMarketValue,
  );
  const canFilterByAccount = accounts.length > 1;

  return (
    <section className="investment-account-tiles" aria-label="Accounts">
      {sortedAccounts.map((account) => (
        <AccountTile
          key={account.accountId}
          account={account}
          totalMarketValue={totalMarketValue}
          canFilterByAccount={canFilterByAccount}
          showOwner={showOwner}
          workspaceCurrency={workspaceCurrency}
          isHighlighted={account.accountId === highlightedAccountId}
          isSelected={account.accountId === selectedAccountId}
          onSelectAccount={onSelectAccount}
          onUpdate={onUpdate}
        />
      ))}
      <AddAccountTile onUpdate={onUpdate} isOnly={accounts.length === 0} />
    </section>
  );
}
