import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { createAppNavigation, moreDestinationSections } from "../../src/components/app-shell/nav";
import { directorySource, reviewComponentsSource, source } from "./source-helpers";

const projectRoot = path.resolve(import.meta.dirname, "../..");

test("Phase 4 exposes only the canonical transaction route modules", async () => {
  for (const route of ["transactions/page.tsx", "transactions/review/page.tsx", "transactions/all/page.tsx"]) {
    assert.equal(existsSync(path.join(projectRoot, "src/app/(app)", route)), true);
  }

  for (const legacyRoute of ["imports", "imports/review", "expenses"]) {
    assert.equal(existsSync(path.join(projectRoot, "src/app/(app)", legacyRoute, "page.tsx")), false);
  }
});

test("transaction workflow links and import completion use canonical destinations", async () => {
  const [workflow, importPreview, reviewQueue, allTransactions] = await Promise.all([
    source("src/components/transactions/transactions-workflow-nav.tsx"),
    directorySource("src/components/imports"),
    reviewComponentsSource(),
    source("src/app/(app)/transactions/all/page.tsx"),
  ]);

  assert.match(workflow, /href: "\/transactions"/);
  assert.match(workflow, /href: "\/transactions\/review"/);
  assert.match(workflow, /href: "\/transactions\/all"/);
  assert.match(workflow, /label: "History"/);
  assert.match(importPreview, /`\/transactions\/review\?import=/);
  assert.match(importPreview, /buildHistoryMonthHref/);
  assert.match(importPreview, /latestTransactionDate/);
  assert.doesNotMatch(importPreview, /params.set\("q"/);
  assert.match(reviewQueue, /`\/transactions\/all\?transactionId=/);
  assert.match(reviewQueue, /&month=/);
  assert.match(allTransactions, /parseHistoryQuery/);
});

test("navigation model carries parent activity, beta, and attention metadata", async () => {
  const nav = await source("src/components/app-shell/nav.ts");
  const shell = await source("src/components/app-shell/app-shell-client.tsx");

  assert.match(nav, /label: "Transactions"[\s\S]*attention: "review"/);
  assert.match(nav, /label: "Investments"[\s\S]*betaLabel: "Beta"/);
  assert.match(nav, /label: "More"[\s\S]*activePaths:/);
  assert.doesNotMatch(nav, /title: "Money"|title: "More"|title: "Manage"/);
  assert.match(shell, /navigation\.titleItems\.find/);
  assert.match(shell, /navigation\.mobileItems\.map/);
  assert.doesNotMatch(shell, /item\.href ===/);
});

test("desktop navigation groups Overview, Wealth, and Household and leaves Settings to the account control", () => {
  const navigation = createAppNavigation();
  const desktopItems = navigation.desktopSections.flatMap((section) => section.items);
  const moreActiveHrefs = navigation.mobileItems
    .find((item) => item.href === "/more")
    ?.activePaths?.map((path) => path.href);

  assert.deepEqual(navigation.desktopSections.map((section) => section.title), ["Overview", "Wealth", "Household"]);
  assert.equal(desktopItems.some((item) => item.href === "/settings"), false);
  assert.equal(desktopItems.find((item) => item.href === "/settlements")?.visibility, "multi-member");
  assert.deepEqual(moreDestinationSections.map((section) => section.title), ["Wealth", "Household", "Workspace"]);
  assert.deepEqual(moreActiveHrefs, ["/more", "/investments", "/recurring", "/settlements", "/settings"]);
  assert.ok(navigation.titleItems.some((item) => item.href === "/settings"));
});

test("the review URL synchronizer preserves pageSize on canonical routes", async () => {
  const reviewQueue = await reviewComponentsSource();

  assert.match(reviewQueue, /window\.location\.pathname/);
  assert.doesNotMatch(reviewQueue, /delete\("pageSize"\)/);
});

test("Phase 7 Review and History copy no longer promise a lifetime ledger", async () => {
  const [workflow, layout, reviewQueue, historyClient, importPreview] = await Promise.all([
    source("src/components/transactions/transactions-workflow-nav.tsx"),
    source("src/app/(app)/transactions/layout.tsx"),
    reviewComponentsSource(),
    source("src/components/expenses/expenses-page-client.tsx"),
    directorySource("src/components/imports"),
  ]);

  assert.doesNotMatch(workflow, /All transactions/);
  assert.doesNotMatch(layout, /lifetime|complete history/i);
  assert.match(reviewQueue, /Open in History/);
  assert.match(reviewQueue, /All remaining/);
  assert.doesNotMatch(historyClient, /Visible in ledger|complete history|Open in ledger/);
  assert.match(importPreview, /Open this statement in History/);
});

test("transaction surfaces do not retain obsolete expenses copy or review header styles", async () => {
  const [allTransactions, globalStyles] = await Promise.all([
    source("src/components/expenses/expenses-page-client.tsx"),
    source("src/app/globals.css"),
  ]);

  assert.doesNotMatch(allTransactions, /Could not load expenses|Loading expenses/);
  assert.doesNotMatch(globalStyles, /\.review-page-header\b|\.bulk-controls-legacy\b/);
});
