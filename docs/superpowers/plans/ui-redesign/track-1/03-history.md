# Slice 3 — History + Date Pickers

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-history`
- **Base branch:** `cursor/ui-import`

## Files To Change

- `src/components/expenses/expenses-page-client.tsx`: 1,784 lines, 66,977 bytes, over the limit, so it must be split. ESLint reports exactly two pre-existing `react-hooks/refs` errors ("Cannot update ref during render"), at lines 314–315: `accountsRef.current = filterOptions.accounts` and `monthFilterRef.current = monthFilter`.
- `src/components/expenses/history-month-nav.tsx` → `MonthStepper`
- `src/components/expenses/allocation-editor.tsx`, `refund-link.tsx`, `member-attribution-fields.tsx`, `classification-type-picker.tsx`: restyle in place.
- `src/components/dates/date-picker.tsx`, `month-picker.tsx`, `picker-icons.tsx`: restyle onto tokens. `ui/month-stepper.tsx` and every other date control share them, so the `date-picker-*` rules in `src/app/legacy/07-pickers-and-investments.css` can then be deleted.
- `src/app/(app)/transactions/all/page.tsx`
- Replace `CategorySelect` with `CategoryPicker` and `@/components/shared/modal` with `ui/modal` / `ui/sheet` in this surface.

## Commits

1. **Refs fix** on its own: move the two render-time ref writes into an effect (or replace the refs with state), so `react-hooks/refs` reports 0 errors. No markup change.
2. **Extract** presentational sections, with no markup or class change, until the client is under 20,000 bytes.
3. **Restyle** onto primitives, switch to `CategoryPicker`, and delete the orphaned legacy rules.

## Extraction Candidates (`src/components/expenses/history/`, in order)

| File | Content | Source |
| --- | --- | --- |
| `imported-transactions-table.tsx` | "Imported from the bank" `DataTable` + mobile cards | ~1419–1658 |
| `manual-entry-sheet.tsx` | Add/edit manual entry: `Sheet`, `Field`, `Input`, `CategoryPicker`, member attribution | ~1016–1258 |
| `manual-entries-table.tsx` | "Cash and one-off entries" `DataTable` | ~1297–1418 |
| `history-results-summary.tsx` | Result counts, "no longer need review" `EmptyState` | ~954–1015 |
| `allocation-sheet.tsx` | "Adjust reporting period": wraps `AllocationEditor` | ~1735–1784 |
| `delete-entry-dialog.tsx` | "Delete this entry?" `ConfirmationModal` | ~1259–1296 |
| `history-filter-bar.tsx` | Month, account, review-status, and search filters | client body |
| `history-form-state.ts` | Manual-entry form defaults, validation, and messages | 132–256 |

Move URL filters, load generation, and popstate restore into `use-history-query.ts` only if the orchestrator is still over 20,000 bytes after the extracts above.

## `CategoryPicker` First Consumer

`CategoryPicker` has no consumers in `src/` yet; History is its first real use, and Review (slice 4b) depends on it. Give it a real-browser pass here: keyboard open/filter/select, create-from-query if wired, empty and long catalogs, Hebrew names, 390×844 inside the manual-entry sheet. Fix primitive bugs in `src/components/ui/category-picker.tsx` with a test in `tests/review/ui-primitives.test.ts`.

## Primitives

`MonthStepper`, `Field`, `Input`, `Select`, `Checkbox`, `CategoryPicker`, `DataTable`, `MoneyAmount`, `Badge`, `Sheet`, `ConfirmationModal`, `EmptyState`, `StatusBanner`, `Tooltip`, `SkeletonTable`, `sonner` Undo toasts.

## Invariants

- Filters live in the URL, and Back/Forward restores them without a full reload.
- Manual-entry category values stay workspace catalog UUIDs (`category-surfaces.spec.ts`).
- Allocation months, the refund link, and History deep links from Reports keep working.
- Member attribution fields scale to N members; no 2-member assumption.
- History grows the page scrollport (`transactions-header.spec.ts`); pending-FX disclosures stay visible.

## Done Means

- `npx eslint src/components/expenses src/components/dates` reports 0 errors and 0 warnings.
- `playwright test tests/e2e/transactions-navigation.spec.ts tests/e2e/transactions-header.spec.ts tests/e2e/category-surfaces.spec.ts tests/e2e/date-pickers.spec.ts tests/e2e/report-drilldown.spec.ts tests/e2e/accessibility.spec.ts` pass with 0 skipped. `report-drilldown` covers "an imported June allocation opens its August source in History". Also run `npm run test:calendar`.
- `npm run test:instant` passes for `/transactions/all`.
- The builder added, edited, and deleted a manual entry (choosing its category through `CategoryPicker`), used Undo, adjusted a reporting period, filtered, and pressed Back to see the filters restore. They did this at 390×844, 960, and 1280 px, with a Hebrew merchant visible.
