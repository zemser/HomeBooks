import assert from "node:assert/strict";
import test from "node:test";

import { reviewComponentsSource, source } from "./source-helpers";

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
  assert.match(reviewQueue, /<h2 className="sr-only">This transaction<\/h2>/);
  assert.match(reviewQueue, /table-row-checked/);
  assert.match(reviewQueue, /Check more rows to classify them together in this panel/);
  assert.doesNotMatch(reviewQueue, /Selected transaction/);
});

test("category picker follows the controlled value when the selected row changes", async () => {
  const [picker, reviewQueue] = await Promise.all([
    source("src/components/ui/category-picker.tsx"),
    reviewComponentsSource(),
  ]);

  assert.match(picker, /useEffect\(\(\) => \{\s*setInputValue\(value\);\s*\}, \[value\]\)/);
  assert.match(reviewQueue, /<CategoryPicker[\s\S]*?key=\{selectedTransaction\.id\}/);
  assert.doesNotMatch(reviewQueue, /CategoryCombobox|category-combobox/);
});

test("category picker creates inline, never creates on Enter, and Review hands it the created id", async () => {
  const [picker, reviewQueue] = await Promise.all([
    source("src/components/ui/category-picker.tsx"),
    reviewComponentsSource(),
  ]);

  assert.match(picker, /Create &ldquo;\{trimmedQuery\}&rdquo;/);
  assert.doesNotMatch(picker, /onKeyDown[\s\S]{0,200}handleCreate/);
  assert.match(reviewQueue, /async function createCategoryForPicker\(name: string\) \{\s*const created = await createCategory\(name\);\s*return created\.id;/);
  assert.match(reviewQueue, /onCreateCategory=\{createCategoryForPicker\}/);
  assert.match(reviewQueue, /review-category-picker input/);
  assert.match(reviewQueue, /document\.querySelector\('\[role="dialog"\]'\)/);
});
