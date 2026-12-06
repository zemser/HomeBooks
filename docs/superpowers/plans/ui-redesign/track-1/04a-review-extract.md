# Slice 4a — Review Mechanical Extract

Part of [Track 1 Completion Plan](../track-1-completion.md). Read `docs/review-workspace-spec.md` and `.cursor/rules/review-workspace.mdc` first. The restyle is a separate PR, [4b](./04b-review-restyle.md).

- **Branch:** `cursor/ui-review-extract`
- **Base branch:** `cursor/ui-history`

## Goal

Split `src/components/expenses/review-queue-client.tsx` (2,603 lines, 108,366 bytes, 5.4× the limit) so every file is under 20,000 bytes, with **no visual or behavior change**. Code moves verbatim: same markup, same class names, same `data-testid`s, same effects and dependency arrays. The only edits are imports, exports, and the props needed to pass state across the new boundaries.

Also update `.cursor/rules/review-workspace.mdc` so its globs cover `src/components/expenses/review/**`.

## Extraction Candidates (`src/components/expenses/review/`, in order)

Presentational sections first:

| File | Content | Source |
| --- | --- | --- |
| `review-queue-table.tsx` | Table, checkboxes, pagination, ≤640 px cards | main body |
| `review-detail-panel.tsx` | Identity, facts, `CopyMerchantName`, single-row form, **Save and next** | 546–623 + body |
| `review-batch-panel.tsx` / `review-batch-dialog.tsx` / `review-mobile-batch-bar.tsx` | Wide inline batch, stacked `Modal`, bottom bar above `.app-mobile-nav` | main body |
| `bulk-classification-fields.tsx` | `BulkClassificationFields` | 474–545 |
| `review-toolbar.tsx` | Scope identity and progress, view tabs, filter disclosure and chips, shortcuts button | main body |
| `review-import-scope-picker.tsx` | `ImportScopePicker` ("Switch statement") | 116–216 |
| `review-format.ts` | `getSelectedTransaction`, `formatReviewImportRange`, `formatReviewReportMonth` | 217–262 |

These are already standalone functions, so moving them is a pure move, not a state change:

| File | Content | Source |
| --- | --- | --- |
| `use-review-breakpoint.ts` | `useReviewStacked` and its `subscribe`/snapshot helpers, `(max-width: 960px)` | 265–292 |
| `use-review-board-lock.ts` | Rem threshold constants (287–292), `reviewChromeHeight` (294), `useReviewBoardLock` (311–473) | 287–473 |

Only if the orchestrator is still over 20,000 bytes: move the keyboard shortcuts and help dialog into `use-review-keyboard.ts`, then the single/bulk posts, merchant rules, and Undo into `use-review-mutations.ts`. Moving state logic is the main way this slice could break behavior, so keep each hook's body verbatim and list in the PR body what moved.

## Invariants

- Every invariant in [4b](./04b-review-restyle.md#invariants-from-docsreview-workspace-specmd) holds unchanged, since nothing visual changes.
- The `c` shortcut selectors (`review-queue-client.tsx` ~1697–1700) still match the DOM after the move: `.review-detail .category-combobox input` and `.review-detail .review-batch-fields .category-combobox input`.
- `isBatching = selectedIds.length >= 2` and the stacked-to-wide dialog close path (no `closeBulkClassification`) stay byte-for-byte equivalent.

## Done Means

- `playwright test tests/e2e/review-workflow.spec.ts` passes all tests with 0 skipped, before and after the extract (seed data from slice 0). This spec is the proof of "no visual change".
- `transactions-header.spec.ts`, `accessibility.spec.ts` (`/transactions/review`), and `npm run test:instant` (review route) pass.
- Screenshots of `/transactions/review` at 1280 and 390×844 before and after are identical apart from data.
- `npx eslint src/components/expenses` reports no new errors; every file under `src/components/expenses/review/` and the orchestrator are under 20,000 bytes.
