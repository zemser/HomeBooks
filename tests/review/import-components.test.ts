import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { describeEmptySavedStatements } from "../../src/components/imports/import-format";
import { ImportSaveOutcome } from "../../src/components/imports/import-save-outcome";

test("empty saved-statement copy names every active filter", () => {
  const cases: Array<[Parameters<typeof describeEmptySavedStatements>[0], string]> = [
    [{ needsReviewOnly: true, owner: "everyone", source: null }, "Nothing is waiting for review."],
    [{ needsReviewOnly: true, owner: "mine", source: null }, "You have no statements waiting for review."],
    [{ needsReviewOnly: true, owner: "joint", source: null }, "No joint statements are waiting for review."],
    [{ needsReviewOnly: true, owner: { memberName: "Noa" }, source: null }, "Noa has no statements waiting for review."],
    [{ needsReviewOnly: true, owner: "everyone", source: "Max" }, "No Max statements are waiting for review."],
    [{ needsReviewOnly: false, owner: "mine", source: "Max" }, "You have no Max statements."],
    [{ needsReviewOnly: false, owner: "joint", source: "Max" }, "No joint Max statements match."],
    [{ needsReviewOnly: false, owner: { memberName: "Noa" }, source: "Cal" }, "Noa has no Cal statements."],
    [{ needsReviewOnly: true, owner: "mine", source: "Cal" }, "You have no Cal statements waiting for review."],
    [{ needsReviewOnly: false, owner: "everyone", source: null }, "No statements match."],
  ];

  for (const [filters, expected] of cases) {
    assert.equal(describeEmptySavedStatements(filters), expected);
  }
});

test("the save outcome announces only its message, not its links and buttons", () => {
  const markup = renderToStaticMarkup(createElement(ImportSaveOutcome, {
    isDuplicate: false,
    saveOutcome: { transactionCount: 3, duplicateTransactionCount: 0, automaticRuleCount: 0, updatedCount: 0, newlyValuedCount: 0 },
    lastSavedImport: null,
    onOpenStatement: () => {},
    onImportAnotherFile: () => {},
  }));
  const liveRegion = readElementAt(markup, markup.indexOf('role="status"'));

  assert.equal(markup.match(/role="status"/g)?.length, 1);
  assert.match(liveRegion, /3 new transactions imported\./);
  assert.doesNotMatch(liveRegion, /<a |<button/);
  assert.match(markup, /Upload another statement/);
});

function readElementAt(markup: string, indexInsideOpeningTag: number) {
  const start = markup.lastIndexOf("<", indexInsideOpeningTag);
  const tagName = /^<(\w+)/.exec(markup.slice(start))?.[1];
  assert.ok(tagName, "expected an element with role=status");
  const tagPattern = new RegExp(`<(/?)${tagName}\\b[^>]*>`, "g");
  tagPattern.lastIndex = start;
  let depth = 0;
  for (let match = tagPattern.exec(markup); match; match = tagPattern.exec(markup)) {
    depth += match[1] ? -1 : 1;
    if (depth === 0) return markup.slice(start, tagPattern.lastIndex);
  }
  return markup.slice(start);
}
