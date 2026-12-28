import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

import {
  earlierMonthString,
  nextMonthString,
  normalizeMonthString,
} from "../../src/features/recurring/utils";

function repositoryFile(relativePath: string) {
  return new URL(`../../${relativePath}`, import.meta.url);
}

test("earlierMonthString picks the oldest month across start-date edits", () => {
  assert.equal(earlierMonthString("2026-06", "2026-05", "2026-07-01"), "2026-05-01");
  assert.equal(earlierMonthString(null, undefined, "2026-06"), "2026-06-01");
  assert.equal(earlierMonthString(), null);
});

test("nextMonthString advances a stored month key", () => {
  assert.equal(nextMonthString("2026-05-01"), "2026-06-01");
  assert.equal(normalizeMonthString("2026-05"), "2026-05-01");
});

test("recurring identity edits stay on the rule and amount edits stay on versions", async () => {
  const recurringClientFiles = (await readdir(repositoryFile("src/components/recurring/")))
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => `src/components/recurring/${file}`);
  const [serviceSource, routeSource, versionRouteSource, ...clientSources] = await Promise.all([
    Promise.all(["service", "versions"].map((module) => readFile(repositoryFile(`src/features/recurring/${module}.ts`), "utf8")))
      .then((sources) => sources.join("\n")),
    readFile(repositoryFile("src/app/api/recurring/[recurringEntryId]/route.ts"), "utf8"),
    readFile(
      repositoryFile("src/app/api/recurring/[recurringEntryId]/versions/[versionId]/route.ts"),
      "utf8",
    ),
    ...recurringClientFiles.map((file) => readFile(repositoryFile(file), "utf8")),
  ]);
  const clientSource = clientSources.join("\n");

  assert.ok(recurringClientFiles.includes("src/components/recurring/recurring-page-client.tsx"));

  assert.match(routeSource, /effectiveStartMonth: z\.string\(\)\.trim\(\)\.min\(1\)\.optional\(\)/);
  assert.doesNotMatch(routeSource, /amount: z\.coerce\.number\(\)\.positive\(\)\.optional\(\)/);
  assert.match(serviceSource, /effectiveStartMonth: nextStartMonth/);
  assert.match(serviceSource, /export async function updateRecurringEntryVersion/);
  assert.match(serviceSource, /export async function deleteRecurringEntryVersion/);
  assert.match(
    serviceSource,
    /You can only remove an amount change that has not started yet/,
  );
  assert.match(versionRouteSource, /updateRecurringEntryVersion/);
  assert.match(versionRouteSource, /deleteRecurringEntryVersion/);
  assert.match(clientSource, /label="Starts"/);
  assert.match(clientSource, />Amount<\/FieldLabel>/);
  assert.match(clientSource, /Change amount from a later month/);
  assert.match(clientSource, /versionUpdate: amountChanged && currentVersion/);
  assert.match(clientSource, /canRemoveAmountChange/);
  assert.match(clientSource, /canEditHistoryAmount/);
  assert.match(clientSource, /kind: "save-rule"/);
  assert.match(clientSource, /max=\{latestAllowedStartMonth\}/);
  assert.doesNotMatch(clientSource, /window\.confirm/);
  assert.doesNotMatch(clientSource, /Schedule a future change/);
  assert.doesNotMatch(clientSource, />Effective month</);
  assert.doesNotMatch(clientSource, /Amount now/);
  assert.doesNotMatch(clientSource, /<span>Recurrence<\/span>/);
});

test("manual entry save keeps the row in the matching month and explains reports", async () => {
  const historySourceFiles = [
    "src/components/expenses/expenses-page-client.tsx",
    "src/components/expenses/history/use-history-editors.ts",
    "src/components/expenses/history/manual-entries-table.tsx",
    "src/components/expenses/history/manual-entry-sheet.tsx",
    "src/components/expenses/history/history-form-state.ts",
  ];
  const clientSource = (
    await Promise.all(
      historySourceFiles.map((file) => readFile(repositoryFile(file), "utf8")),
    )
  ).join("\n");

  assert.match(clientSource, /showSavedEntryMonth\(entryMonth, savedId\)/);
  assert.match(clientSource, /JUST_SAVED_ROW_CLASS/);
  assert.match(clientSource, /findVisibleManualEntryRow\(justSavedManualEntryId\)/);
  assert.match(clientSource, /row\.offsetParent !== null/);
  assert.match(clientSource, /if \(!row\) \{\s*return;/);
  assert.match(clientSource, /dismissStatus\(\)/);
  assert.match(clientSource, /setSavedEntryMonth\(null\)/);
  assert.match(clientSource, /Reports under Income/);
  assert.match(clientSource, /spending on Reports/);
  assert.match(clientSource, /Add expense or income/);
  assert.match(clientSource, /Cash and one-off entries/);
});
