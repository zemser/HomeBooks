# Slice 3 — Phase 4c History

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-history`
- **Base branch:** `cursor/ui-import`

## Files To Change

- `src/components/expenses/expenses-page-client.tsx`: 1,784 lines, 66,977 bytes. It has pre-existing `react-hooks/refs` lint errors from refs read during render (`monthFilterRef`, `accountsRef`, `previousServerQueryRef`, `previousServerFilterRef`, ... at lines 307–312 and 472–473).
- `src/components/expenses/history-month-nav.tsx` → `MonthStepper`
- `src/components/expenses/allocation-editor.tsx`, `refund-link.tsx`, `member-attribution-fields.tsx`, `classification-type-picker.tsx`
- `src/components/dates/date-picker.tsx`, `month-picker.tsx`, `picker-icons.tsx`: restyle onto tokens. `ui/month-stepper.tsx` and every other date control share them, so the `date-picker-*` rules in `src/app/legacy/07-pickers-and-investments.css` can then be deleted.
- `src/app/(app)/transactions/all/page.tsx`
- Replace `CategorySelect` with `CategoryPicker` and `@/components/shared/modal` with `ui/modal` / `ui/sheet` in this surface.

## Decomposition (`src/components/expenses/history/`)

| File | Content | Source |
| --- | --- | --- |
| `history-form-state.ts` | Manual-entry form defaults, validation, and messages | lines 132–256 |
| `use-history-query.ts` | URL-driven filters, load generation, popstate restore, fetch. Replace ref reads during render with state or event/effect-only reads to clear `react-hooks/refs` | client body ~300–520 |
| `history-filter-bar.tsx` | Month, account, review-status, and search filters | client body |
| `history-results-summary.tsx` | Result counts, "no longer need review" `EmptyState` | ~954–1015 |
| `manual-entries-table.tsx` | "Cash and one-off entries" `DataTable` | ~1297–1418 |
| `imported-transactions-table.tsx` | "Imported from the bank" `DataTable` + mobile cards | ~1419–1658 |
| `manual-entry-sheet.tsx` | Add/edit manual entry: `Sheet`, `Field`, `Input`, `CategoryPicker`, member attribution | ~1016–1258 |
| `delete-entry-dialog.tsx` | "Delete this entry?" `ConfirmationModal` | ~1259–1296 |
| `allocation-sheet.tsx` | "Adjust reporting period": wraps `AllocationEditor` | ~1735–1784 |

`expenses-page-client.tsx` stays the orchestrator, under 12 KB.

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
- `npx playwright test tests/e2e/transactions-navigation.spec.ts tests/e2e/transactions-header.spec.ts tests/e2e/category-surfaces.spec.ts tests/e2e/date-pickers.spec.ts tests/e2e/report-drilldown.spec.ts tests/e2e/accessibility.spec.ts` pass. `report-drilldown` covers "an imported June allocation opens its August source in History". Also run `npm run test:calendar`.
- `npm run test:instant` passes for `/transactions/all`.
- The builder added, edited, and deleted a manual entry, used Undo, adjusted a reporting period, filtered, and pressed Back to see the filters restore. They did this at 390×844, 960, and 1280 px, with a Hebrew merchant visible.
