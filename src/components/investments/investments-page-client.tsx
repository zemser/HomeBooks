"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { InvestmentAccountTiles } from "@/components/investments/investment-account-tiles";
import {
  InvestmentHoldingsBoard,
  type HoldingsSortDirection,
  type HoldingsSortKey,
} from "@/components/investments/investment-holdings-board";
import { InvestmentOverview } from "@/components/investments/investment-overview";
import {
  InvestmentUpdateSheet,
  type InvestmentUpdateResult,
} from "@/components/investments/investment-update-sheet";
import {
  changeTone,
  formatPercent,
  formatSignedPercent,
  formatSnapshotDate,
} from "@/components/investments/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { KpiCard } from "@/components/ui/kpi-card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StatusBanner } from "@/components/ui/status-banner";
import { Tab, TabList, TabPanel, Tabs } from "@/components/ui/tabs";
import {
  INVESTMENT_ACCOUNT_STALE_AFTER_DAYS,
  buildInvestmentOwnerShares,
  buildInvestmentPortfolioSummary,
  daysSinceSnapshot,
} from "@/features/investments/holdings-table";
import type {
  InvestmentAccountHoldingsSnapshot,
  InvestmentAssetClass,
} from "@/features/investments/types";
import type { WorkspaceMemberSettingsItem } from "@/features/workspaces/types";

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

type HoldingsJumpOptions = {
  accountId?: string | null;
  assetClass?: InvestmentAssetClass | null;
  sortKey?: HoldingsSortKey;
  sortDirection?: HoldingsSortDirection;
};

const HIGHLIGHT_DURATION_MS = 2400;
const COMBINED_OWNER = "combined";

const VIEWS = [
  { id: "overview", label: "Overview" },
  { id: "holdings", label: "Holdings" },
  { id: "accounts", label: "Accounts" },
] as const;

type InvestmentsView = (typeof VIEWS)[number]["id"];

function parseView(value: string | null): InvestmentsView {
  return VIEWS.find((view) => view.id === value)?.id ?? "overview";
}

export function InvestmentsPageClient({
  initialAccounts,
  members,
  currentMemberId,
  workspaceCurrency,
}: InvestmentsPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const view = parseView(searchParams.get("view"));
  const [accounts, setAccounts] = useState(initialAccounts);
  const [ownerFilter, setOwnerFilter] = useState<string | null>(null);
  const [holdingsAccountId, setHoldingsAccountId] = useState<string | null>(null);
  const [holdingsAssetClass, setHoldingsAssetClass] = useState<InvestmentAssetClass | null>(null);
  const [holdingsSortKey, setHoldingsSortKey] = useState<HoldingsSortKey>("value");
  const [holdingsSortDirection, setHoldingsSortDirection] = useState<HoldingsSortDirection>("desc");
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
  const ownerShares = buildInvestmentOwnerShares(accounts);
  const activeOwner = owners.some((member) => member.id === ownerFilter) ? ownerFilter : null;
  const scopedAccounts = activeOwner
    ? accounts.filter((account) => account.ownerMemberId === activeOwner)
    : accounts;
  const activeHoldingsAccountId =
    holdingsAccountId && scopedAccounts.some((account) => account.accountId === holdingsAccountId)
      ? holdingsAccountId
      : null;
  const showOwner = activeOwner === null && owners.length > 1;
  const summary = buildInvestmentPortfolioSummary(accounts, activeOwner);
  const today = new Date();
  const staleAccountCount = scopedAccounts.filter((account) => {
    const days = daysSinceSnapshot(account.snapshotDate, today);
    return days !== null && days > INVESTMENT_ACCOUNT_STALE_AFTER_DAYS;
  }).length;

  function selectView(next: InvestmentsView) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "overview") {
      params.delete("view");
    } else {
      params.set("view", next);
    }
    const query = params.toString();
    window.history.pushState(null, "", query ? `?${query}` : window.location.pathname);
  }

  function handleSelectOwner(nextOwner: string | null) {
    setOwnerFilter(nextOwner);
    setHoldingsAccountId(null);
    setHoldingsAssetClass(null);
  }

  function openHoldings(options: HoldingsJumpOptions = {}) {
    if (options.accountId !== undefined) {
      setHoldingsAccountId(options.accountId);
    }
    if (options.assetClass !== undefined) {
      setHoldingsAssetClass(options.assetClass);
    }
    if (options.sortKey !== undefined) {
      setHoldingsSortKey(options.sortKey);
      setHoldingsSortDirection(
        options.sortDirection ?? (options.sortKey === "name" ? "asc" : "desc"),
      );
    }
    selectView("holdings");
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

  const snapshotLabel = summary.singleSnapshotDate
    ? `as of ${formatSnapshotDate(summary.singleSnapshotDate)}`
    : "each as of its latest export";
  const portfolioLabel = activeOwner
    ? owners.find((member) => member.id === activeOwner)?.displayName ?? "Portfolio"
    : owners.length > 1 ? "Household portfolio" : "Portfolio";
  const ownerOptions = [
    { value: COMBINED_OWNER, label: "Combined" },
    ...owners.map((member) => {
      const share = ownerShares.get(member.id)?.sharePct ?? null;
      return {
        value: member.id,
        label: share !== null ? `${member.displayName} · ${formatPercent(share)}` : member.displayName,
      };
    }),
  ];

  return (
    <section className="flex flex-col gap-6">
      {accounts.length > 0 ? (
        <section className="flex flex-col gap-4" aria-label="Portfolio summary">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">
            <KpiCard
              label={portfolioLabel}
              amount={summary.totalMarketValue}
              currency={workspaceCurrency}
              tier="primary"
              subtitle={
                <>
                  {summary.accountCount} {summary.accountCount === 1 ? "account" : "accounts"} ·{" "}
                  {summary.positionCount} {summary.positionCount === 1 ? "position" : "positions"} ·{" "}
                  {snapshotLabel}
                </>
              }
            />
            {summary.totalInvested !== null ? (
              <KpiCard label="Invested" amount={summary.totalInvested} currency={workspaceCurrency} />
            ) : null}
            {summary.totalGainLoss !== null ? (
              <KpiCard
                label="Unrealized gain/loss"
                amount={summary.totalGainLoss}
                currency={workspaceCurrency}
                moneyTone="auto"
                subtitle={
                  <span className={changeTone(summary.totalGainLoss)}>
                    {formatSignedPercent(summary.totalGainLossPct)}
                  </span>
                }
              />
            ) : null}
            {summary.changeSincePrevious !== null ? (
              <KpiCard
                label="Since previous exports"
                amount={summary.changeSincePrevious}
                currency={workspaceCurrency}
                moneyTone="auto"
                subtitle={
                  summary.comparedAccountCount < summary.accountCount
                    ? `${summary.comparedAccountCount} of ${summary.accountCount} accounts have an earlier export`
                    : undefined
                }
              />
            ) : null}
          </div>

          {owners.length > 1 ? (
            <div className="max-w-full overflow-x-auto">
              <SegmentedControl
                aria-label="Show portfolio for"
                value={activeOwner ?? COMBINED_OWNER}
                onChange={(next) => handleSelectOwner(next === COMBINED_OWNER ? null : next)}
                options={ownerOptions}
              />
            </div>
          ) : null}
        </section>
      ) : null}

      {notice ? (
        <StatusBanner tone={notice.tone === "success" ? "positive" : "warning"}>{notice.message}</StatusBanner>
      ) : null}

      {accounts.length === 0 ? (
        <InvestmentAccountTiles
          accounts={scopedAccounts}
          totalMarketValue={summary.totalMarketValue}
          showOwner={showOwner}
          workspaceCurrency={workspaceCurrency}
          highlightedAccountId={highlightedAccountId}
          onViewHoldings={(accountId) => openHoldings({ accountId, assetClass: null })}
          onUpdate={openUpdate}
        />
      ) : (
        <Tabs selectedKey={view} onSelectionChange={(key) => selectView(parseView(String(key)))}>
          <div className="flex items-center gap-2 min-[641px]:gap-3">
            <TabList aria-label="Investments view" className="min-w-0 flex-1">
              {VIEWS.map((item) => (
                <Tab
                  key={item.id}
                  id={item.id}
                  className="px-2 min-[641px]:px-3.5"
                  badge={
                    item.id === "accounts" && staleAccountCount > 0 ? (
                      <Badge tone="warning" size="sm">
                        {staleAccountCount}
                        <span className="sr-only"> need an update</span>
                      </Badge>
                    ) : undefined
                  }
                >
                  {item.label}
                </Tab>
              ))}
            </TabList>
            <Button size="sm" className="shrink-0" onClick={() => openUpdate(null, null)}>
              <span>
                Update<span className="sr-only min-[641px]:not-sr-only"> from export</span>
              </span>
            </Button>
          </div>

          <TabPanel id="overview">
            <InvestmentOverview
              accounts={scopedAccounts}
              showOwner={showOwner}
              staleAccountCount={staleAccountCount}
              workspaceCurrency={workspaceCurrency}
              onShowAccounts={() => selectView("accounts")}
              onShowHoldings={() => openHoldings({ accountId: null, assetClass: null })}
              onFilterHoldingsByAssetClass={(assetClass) =>
                openHoldings({ assetClass, accountId: null })
              }
              onFilterHoldingsByAccount={(accountId) =>
                openHoldings({ accountId, assetClass: null })
              }
              onSortHoldingsByReturn={(direction) =>
                openHoldings({
                  accountId: null,
                  assetClass: null,
                  sortKey: "return",
                  sortDirection: direction,
                })
              }
              onSelectOwner={(ownerId) => handleSelectOwner(ownerId)}
            />
          </TabPanel>
          <TabPanel id="holdings">
            <InvestmentHoldingsBoard
              accounts={accounts}
              ownerMemberId={activeOwner}
              selectedAccountId={activeHoldingsAccountId}
              selectedAssetClass={holdingsAssetClass}
              sortKey={holdingsSortKey}
              sortDirection={holdingsSortDirection}
              onSelectAccountId={setHoldingsAccountId}
              onSelectAssetClass={setHoldingsAssetClass}
              onChangeSort={(key, direction) => {
                setHoldingsSortKey(key);
                setHoldingsSortDirection(direction);
              }}
              showOwner={showOwner}
              workspaceCurrency={workspaceCurrency}
            />
          </TabPanel>
          <TabPanel id="accounts">
            <InvestmentAccountTiles
              accounts={scopedAccounts}
              totalMarketValue={summary.totalMarketValue}
              showOwner={showOwner}
              workspaceCurrency={workspaceCurrency}
              highlightedAccountId={highlightedAccountId}
              onViewHoldings={(accountId) => openHoldings({ accountId, assetClass: null })}
              onUpdate={openUpdate}
            />
          </TabPanel>
        </Tabs>
      )}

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
