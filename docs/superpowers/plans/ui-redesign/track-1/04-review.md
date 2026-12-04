# Slice 4 — Phase 4c Review

Part of [Track 1 Completion Plan](../track-1-completion.md). This is the riskiest slice: read `docs/review-workspace-spec.md` and `.cursor/rules/review-workspace.mdc` first.

- **Branch:** `cursor/ui-review`
- **Base branch:** `cursor/ui-history`

## Files To Change

- `src/components/expenses/review-queue-client.tsx`: 2,603 lines, 108,366 bytes (5.4× the limit).
- `src/app/(app)/transactions/review/page.tsx`
- `src/components/workspaces/category-combobox.tsx`: Review is its last consumer. Switch Review to `CategoryPicker`; the combobox imports `@/components/shared/modal` and must be gone before slice 8.
- `src/app/legacy/04-history-and-review-board.css`, `05-review-detail-and-batch.css`, and the review rules in `06-errors-reports-and-responsive.css`
- `.cursor/rules/review-workspace.mdc`: point its globs at `src/components/expenses/review/**` instead of `src/app/legacy/*review*`.

## Build Order (two commits, owner may split into two PRs)

1. **Extract only.** Move code into the files below with no markup, class, or behavior change. Run `review-workflow.spec.ts` and confirm it is green before restyling.
2. **Restyle.** Move the extracted components onto primitives and Tailwind, then delete the orphaned legacy review rules.

## Decomposition (`src/components/expenses/review/`)

| File | Content | Source |
| --- | --- | --- |
| `use-review-breakpoint.ts` | `useReviewStacked` with the `(max-width: 960px)` query, unchanged | lines 263–285 |
| `use-review-board-lock.ts` | Board height lock, rem thresholds, `reviewChromeHeight` | 287–473 |
| `review-format.ts` | `getSelectedTransaction`, `formatReviewImportRange`, `formatReviewReportMonth` | 217–262 |
| `review-import-scope-picker.tsx` | `ImportScopePicker` ("Switch statement") | 116–216 |
| `review-toolbar.tsx` | Scope identity and progress, view tabs, filter disclosure and chips, shortcuts button | main body |
| `review-queue-table.tsx` | Table, checkboxes, pagination, ≤640 px cards | main body |
| `review-detail-panel.tsx` | Identity, facts, `CopyMerchantName`, single-row form, **Save and next** | 546–623 + body |
| `bulk-classification-fields.tsx` | `BulkClassificationFields` | 474–545 |
| `review-batch-panel.tsx` / `review-batch-dialog.tsx` / `review-mobile-batch-bar.tsx` | Wide inline batch, stacked `Modal`, bottom bar above `.app-mobile-nav` | main body |
| `use-review-keyboard.ts` | Shortcuts and the help dialog | main body |
| `use-review-mutations.ts` | Single and bulk posts, merchant rules, `sonner` Undo | main body |

`review-queue-client.tsx` keeps state wiring only, under 16 KB.

## Primitives

`CategoryPicker`, `SegmentedControl`/`Tabs`, `Checkbox`, `Field`, `Select`, `Button`, `Badge`, `MoneyAmount`, `DataTable`, `Modal`, `Tooltip`, `StatusBanner`, `EmptyState`, `SkeletonTable`.

## Invariants (from `docs/review-workspace-spec.md`)

- One breakpoint: `(max-width: 960px)` in CSS and client, via `useSyncExternalStore` + `matchMedia`, with server snapshot `stacked = false`. No `window.innerWidth` reads and no second `min-width: 961px` rule.
- Never lock `.app-shell` or `.page-shell` to `100dvh`. `.app-shell` stays `overflow: visible`, and `.app-main-scroll` stays `overflow-x: hidden`.
- `isBatching = selectedIds.length >= 2`. One marked row saves only that row. There is no **Classify selected** button on wide viewports.
- `.review-detail-body` scrolls, with a non-sticky sibling `.review-decision-actions` footer. `use-review-board-lock.ts` queries `.review-board`, `.review-detail > .review-decision-actions`, and related classes, and the e2e specs target them too. Keep them as hook classes even when the styling moves to Tailwind, or rename them in the code, spec, and tests in one commit.
- Going from stacked to wide with the dialog open closes the dialog and keeps the form. Do not call `closeBulkClassification` on that path.
- The panel swap is an opacity cross-fade of about 150 ms with no slide or height animation. Keyboard shortcuts are instant. Under reduced transparency, the bottom bar is solid.
- The board lock falls back to page scroll below 16rem (locked) or 18rem (unlocked) of available height.

## Done Means

- `npx playwright test tests/e2e/review-workflow.spec.ts` passes all tests with 0 skipped. That needs queued rows, including two rows with the same merchant (see slice 0 data).
- `accessibility.spec.ts` (`/transactions/review`, desktop and mobile), `transactions-header.spec.ts`, `transactions-navigation.spec.ts`, and `npm run test:instant` (review route) pass.
- The builder walked every bullet in the spec's "Slice 1 acceptance" and "Slice 2 acceptance" lists at 1280 px, 980×800, 961, 960, and 390×844, with solo and 2-member workspaces, and recorded the result per bullet in the PR body.
- Every file under `src/components/expenses/review/` is under 16 KB.
