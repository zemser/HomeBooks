import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const projectRoot = path.resolve(import.meta.dirname, "../..");

async function source(relativePath: string) {
  return readFile(path.join(projectRoot, relativePath), "utf8");
}

async function reviewComponentsSource() {
  const directory = "src/components/expenses/review";
  const fileNames = (await readdir(path.join(projectRoot, directory))).sort();
  const contents = await Promise.all([
    source("src/components/expenses/review-queue-client.tsx"),
    ...fileNames.map((fileName) => source(`${directory}/${fileName}`)),
  ]);
  return contents.join("\n");
}

async function importComponentsSource() {
  const directory = "src/components/imports";
  const fileNames = (await readdir(path.join(projectRoot, directory))).sort();
  const contents = await Promise.all(fileNames.map((fileName) => source(`${directory}/${fileName}`)));
  return contents.join("\n");
}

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
    importComponentsSource(),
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
  assert.doesNotMatch(nav, /title: "Money"|title: "More"/);
  assert.match(shell, /navigation\.titleItems\.find/);
  assert.match(shell, /navigation\.mobileItems\.map/);
  assert.doesNotMatch(shell, /item\.href ===/);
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
    importComponentsSource(),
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
