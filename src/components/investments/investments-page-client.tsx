"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { InvestmentAccountTiles } from "@/components/investments/investment-account-tiles";
import { InvestmentAllocationCard } from "@/components/investments/investment-allocation-card";
import { InvestmentHoldingsBoard } from "@/components/investments/investment-holdings-board";
import {
  InvestmentUpdateSheet,
  type InvestmentUpdateResult,
} from "@/components/investments/investment-update-sheet";
import {
  changeTone,
  formatPercent,
  formatSignedMoney,
  formatSignedPercent,
} from "@/components/investments/format";
import type { InvestmentAssetClass } from "@/features/investments/classification";
import {
  buildInvestmentAllocation,
  buildInvestmentPortfolioSummary,
} from "@/features/investments/holdings-table";
import type { InvestmentAccountHoldingsSnapshot } from "@/features/investments/types";
import type { WorkspaceMemberSettingsItem } from "@/features/workspaces/types";
import { formatMoneyWithCurrency } from "@/lib/money/format";

type InvestmentsPageClientProps = {
  initialAccounts: InvestmentAccountHoldingsSnapshot[];
  members: WorkspaceMemberSettingsItem[];
  currentMemberId: string;
  workspaceCurrency: string;
};

type UpdateSession = {
  id: number;
  account: InvestmentAccountHoldingsSnapshot | null;
  file: File | null;
};

const HIGHLIGHT_DURATION_MS = 2400;

export function InvestmentsPageClient({
  initialAccounts,
  members,
  currentMemberId,
  workspaceCurrency,
}: InvestmentsPageClientProps) {
  const router = useRouter();
  const [accounts, setAccounts] = useState(initialAccounts);
  const [ownerFilter, setOwnerFilter] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [selectedAssetClass, setSelectedAssetClass] = useState<InvestmentAssetClass | null>(null);
  const [session, setSession] = useState<UpdateSession | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [notice, setNotice] = useState<{ message: string; tone: "success" | "warning" } | null>(null);
  const [highlightedAccountId, setHighlightedAccountId] = useState<string | null>(null);

  useEffect(() => {
    setAccounts(initialAccounts);
  }, [initialAccounts]);

  useEffect(() => {
    if (!highlightedAccountId) {
      return;
    }

    const timeout = window.setTimeout(() => setHighlightedAccountId(null), HIGHLIGHT_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [highlightedAccountId]);

  const owners = members.filter(
    (member) => accounts.some((account) => account.ownerMemberId === member.id),
  );
  const activeOwner = owners.some((member) => member.id === ownerFilter) ? ownerFilter : null;
  const scopedAccounts = activeOwner
    ? accounts.filter((account) => account.ownerMemberId === activeOwner)
    : accounts;
  const activeAccountId = scopedAccounts.some((account) => account.accountId === selectedAccountId)
    ? selectedAccountId
    : null;
  const showOwner = activeOwner === null && owners.length > 1;
  const summary = buildInvestmentPortfolioSummary(accounts, activeOwner);
  const allocation = buildInvestmentAllocation(accounts, activeOwner, activeAccountId);
  const activeAssetClass = allocation.some((segment) => segment.assetClass === selectedAssetClass)
    ? selectedAssetClass
    : null;
  const ownerShareById = new Map(
    summary.ownerShares.map((owner) => [owner.ownerMemberId, owner.sharePct]),
  );

  function handleOwnerChange(nextOwner: string | null) {
    setOwnerFilter(nextOwner);
    setSelectedAccountId(null);
  }

  function openUpdate(account: InvestmentAccountHoldingsSnapshot | null, file: File | null) {
    setNotice(null);
    setSession((current) => ({ id: (current?.id ?? 0) + 1, account, file }));
    setIsSheetOpen(true);
  }

  function handleSaved(result: InvestmentUpdateResult) {
    if (result.accounts) {
      setAccounts(result.accounts);
    }
    setNotice({ message: result.message, tone: result.tone });
    setHighlightedAccountId(result.accountId);
    setIsSheetOpen(false);
    router.refresh();
  }

  return (
    <section className="stack">
      {accounts.length > 0 ? (
        <section className="investment-summary" aria-label="Portfolio summary">
          <div className="investment-summary-total">
            <span className="muted-text">
              {activeOwner
                ? owners.find((member) => member.id === activeOwner)?.displayName
                : owners.length > 1 ? "Household portfolio" : "Portfolio"}
            </span>
            <strong>{formatMoneyWithCurrency(summary.totalMarketValue, workspaceCurrency)}</strong>
            <span className="muted-text">
              {summary.accountCount} {summary.accountCount === 1 ? "account" : "accounts"} ·{" "}
              {summary.positionCount} {summary.positionCount === 1 ? "position" : "positions"}, each as of its latest export
            </span>
          </div>

          <dl className="investment-summary-figures">
            {summary.totalInvested !== null ? (
              <div>
                <dt>Invested</dt>
                <dd>{formatMoneyWithCurrency(summary.totalInvested, workspaceCurrency)}</dd>
                <span className="table-note">Implied cost basis</span>
              </div>
            ) : null}
            {summary.totalGainLoss !== null ? (
              <div>
                <dt>Unrealized gain/loss</dt>
                <dd className={changeTone(summary.totalGainLoss)}>
                  {formatSignedMoney(summary.totalGainLoss, workspaceCurrency)}
                </dd>
                <span className="table-note">{formatSignedPercent(summary.totalGainLossPct)}</span>
              </div>
            ) : null}
            {summary.changeSincePrevious !== null ? (
              <div>
                <dt>Since previous exports</dt>
                <dd className={changeTone(summary.changeSincePrevious)}>
                  {formatSignedMoney(summary.changeSincePrevious, workspaceCurrency)}
                </dd>
                {summary.comparedAccountCount < summary.accountCount ? (
                  <span className="table-note">
                    {summary.comparedAccountCount} of {summary.accountCount} accounts have an earlier export
                  </span>
                ) : null}
              </div>
            ) : null}
          </dl>

          {owners.length > 1 ? (
            <div className="statement-filters investment-owner-switch" role="group" aria-label="Show portfolio for">
              <button
                type="button"
                className="statement-filter"
                aria-pressed={activeOwner === null}
                onClick={() => handleOwnerChange(null)}
              >
                Combined
              </button>
              {owners.map((member) => {
                const ownerShare = ownerShareById.get(member.id) ?? null;

                return (
                  <button
                    key={member.id}
                    type="button"
                    className="statement-filter"
                    aria-pressed={activeOwner === member.id}
                    onClick={() => handleOwnerChange(member.id)}
                  >
                    {member.displayName}
                    {ownerShare !== null ? ` · ${formatPercent(ownerShare)}` : ""}
                  </button>
                );
              })}
            </div>
          ) : null}
        </section>
      ) : null}

      {notice ? (
        <p className={`status ${notice.tone}`} role="status">
          {notice.message}
        </p>
      ) : null}

      {accounts.length > 0 ? (
        <InvestmentAllocationCard
          segments={allocation}
          summary={summary}
          selectedAssetClass={activeAssetClass}
          onSelectAssetClass={setSelectedAssetClass}
          workspaceCurrency={workspaceCurrency}
        />
      ) : null}

      <InvestmentAccountTiles
        accounts={scopedAccounts}
        totalMarketValue={summary.totalMarketValue}
        showOwner={showOwner}
        workspaceCurrency={workspaceCurrency}
        highlightedAccountId={highlightedAccountId}
        selectedAccountId={activeAccountId}
        onSelectAccount={setSelectedAccountId}
        onUpdate={openUpdate}
      />

      <InvestmentHoldingsBoard
        accounts={accounts}
        ownerMemberId={activeOwner}
        accountId={activeAccountId}
        assetClass={activeAssetClass}
        onClearAccount={() => setSelectedAccountId(null)}
        onClearAssetClass={() => setSelectedAssetClass(null)}
        showOwner={showOwner}
        workspaceCurrency={workspaceCurrency}
      />

      {session ? (
        <InvestmentUpdateSheet
          key={session.id}
          open={isSheetOpen}
          onClose={() => setIsSheetOpen(false)}
          onSaved={handleSaved}
          initialFile={session.file}
          targetAccount={session.account}
          accounts={accounts}
          members={members}
          currentMemberId={currentMemberId}
          workspaceCurrency={workspaceCurrency}
        />
      ) : null}
    </section>
  );
}
