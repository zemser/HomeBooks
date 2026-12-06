import assert from "node:assert/strict";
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

test("a new batch starts empty and does not keep the previous category", async () => {
  const reviewQueue = await reviewComponentsSource();

  assert.match(reviewQueue, /function replaceBulkForm\(next: BulkFormState\) \{\s*setBulkForm\(next\);\s*setBulkFormGeneration/);
  assert.match(
    reviewQueue,
    /if \(\(!isMarked && current\.length === 0\) \|\| next\.length === 0\) \{\s*replaceBulkForm\(emptyBulkForm\);/,
  );
  assert.match(reviewQueue, /if \(startingEmpty\) replaceBulkForm\(emptyBulkForm\)/);
  assert.match(reviewQueue, /function closeBulkClassification\(\) \{[\s\S]*replaceBulkForm\(emptyBulkForm\)/);
  assert.match(reviewQueue, /closeBulkClassification\(\);\s*removeReviewedTransactions/);
  assert.match(reviewQueue, /key=\{formGeneration\}/);
  assert.doesNotMatch(reviewQueue, /isBulkModalOpen \? "bulk-open" : "bulk-closed"/);
  assert.match(reviewQueue, /function openBulkClassification\(\) \{\s*setIsBulkModalOpen\(true\);/);
  assert.match(reviewQueue, /if \(isStacked\) setIsBulkModalOpen\(true\);/);
  assert.match(reviewQueue, /classificationType: singleForm\.classificationType/);
  assert.match(reviewQueue, /getReviewStackedServerSnapshot\(\) \{\s*return false;/);
  assert.match(reviewQueue, /max-width: 960px/);
  assert.doesNotMatch(reviewQueue, /min-width:\s*961px/);
  assert.doesNotMatch(reviewQueue, /window\.innerWidth/);
});

test("checking a review row also focuses it in the detail panel", async () => {
  const reviewQueue = await reviewComponentsSource();

  assert.match(
    reviewQueue,
    /function toggleSelectedTransaction\(transactionId: string\) \{[\s\S]*?setSelectedTransactionId\(transactionId\);/,
  );
  assert.match(reviewQueue, /<h2>This transaction<\/h2>/);
  assert.match(reviewQueue, /table-row-checked/);
  assert.match(reviewQueue, /Check more rows to classify them together in this panel/);
  assert.doesNotMatch(reviewQueue, /Selected transaction/);
});

test("category combobox follows the controlled value when the selected row changes", async () => {
  const [combobox, reviewQueue] = await Promise.all([
    source("src/components/workspaces/category-combobox.tsx"),
    reviewComponentsSource(),
  ]);

  assert.match(combobox, /useEffect\(\(\) => \{\s*setQuery\(value\);\s*\}, \[value\]\)/);
  assert.doesNotMatch(combobox, /if \(!isOpen\) setQuery\(value\)/);
  assert.match(reviewQueue, /key=\{selectedTransaction\.id\}/);
});

test("category combobox opens a modal to create a workspace category and never creates on Enter", async () => {
  const [combobox, reviewQueue] = await Promise.all([
    source("src/components/workspaces/category-combobox.tsx"),
    reviewComponentsSource(),
  ]);

  assert.match(combobox, /import \{ Modal \} from "@\/components\/shared\/modal"/);
  assert.match(combobox, /else if \(event\.key === "Enter" && isOpen\) \{\s*event\.preventDefault\(\);\s*if \(options\[activeIndex\]\) selectValue\(options\[activeIndex\]\.value\);\s*\}/);
  assert.match(combobox, /title="Add workspace category"/);
  assert.match(combobox, /This adds a shared category for everyone in this household workspace\./);
  assert.match(combobox, /already exists in this workspace\./);
  assert.match(reviewQueue, /document\.querySelector\('\[role="dialog"\]'\)/);
});
