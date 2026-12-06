# Slice 4b — Review Restyle + `CategoryPicker`

Part of [Track 1 Completion Plan](../track-1-completion.md). This is the riskiest slice: read `docs/review-workspace-spec.md` and `.cursor/rules/review-workspace.mdc` first. It restyles the files that [4a](./04a-review-extract.md) extracted.

- **Branch:** `cursor/ui-review-restyle`
- **Base branch:** `cursor/ui-review-extract`

## Files To Change

- `src/components/expenses/review/*` and `review-queue-client.tsx`: move onto primitives and Tailwind.
- `src/app/(app)/transactions/review/page.tsx`
- `src/components/ui/category-picker.tsx`: extend `onCreateCategory` (see below).
- Switch Review from `CategoryCombobox` to `CategoryPicker`. Review is the combobox's last consumer; the file itself is deleted in slice 7.
- Legacy partials: delete the review rules this slice orphans in `04-history-and-review-board.css`, `05-review-detail-and-batch.css`, and `06-errors-reports-and-responsive.css`.

## `CategoryPicker` Changes

- **Create-and-select contract:** `CategoryCombobox.onCreateCategory(name) => Promise<string>` returns the new id, and the combobox selects it. `CategoryPicker.onCreateCategory(query) => void | Promise<void>` does not. Extend the picker so `onCreateCategory` may return the new id (`Promise<string | void>`) and the picker calls `onChange(id)` when it does. Add a test in `tests/review/ui-primitives.test.ts`. Without this, creating a category in Review leaves the field empty.
- **`c` shortcut:** the shortcut focuses `.review-detail .category-combobox input` or `.review-detail .review-batch-fields .category-combobox input` (`review-queue-client.tsx` ~1697–1700 before 4a; now in the keyboard code). Change these selectors to the picker's input in the same commit as the switch, or `c` silently stops working. Cover it in `review-workflow.spec.ts` if it is not already.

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
- The dense Transactions header: title and tabs share one row and do not move when switching tabs (spec "Slice 3 acceptance").

## Done Means

- `playwright test tests/e2e/review-workflow.spec.ts` passes all tests with 0 skipped, including create-category-and-select and the `c` shortcut.
- `accessibility.spec.ts` (`/transactions/review`, desktop and mobile), `transactions-header.spec.ts`, `transactions-navigation.spec.ts`, and `npm run test:instant` (review route) pass. `npm run test:review` passes with the new `CategoryPicker` test.
- The builder walked every bullet in the spec's "Slice 1 acceptance", "Slice 2 acceptance", and "Slice 3 acceptance" lists (dense header, `transactions-header.spec.ts`) at 1280 px, 980×800, 961, 960, and 390×844, with solo and 2-member workspaces, and recorded the result per bullet in the PR body.
- `rg -n 'category-combobox' src/components/expenses` prints nothing. Every changed file is under 20,000 bytes.
