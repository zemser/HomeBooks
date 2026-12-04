# Slice 6 — Phase 5 Recurring

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-recurring`
- **Base branch:** `cursor/ui-investments`

## Files To Change

- `src/components/recurring/recurring-page-client.tsx`: 1,570 lines, 58,834 bytes. It imports `@/components/shared/{modal,confirmation-modal,currency-input}` and `@/components/workspaces/category-select`.
- `src/components/recurring/normalization-mode-select.tsx` → `ui/select`
- `src/components/shared/currency-input.tsx`: rebuild on `ui/input` (keep it as a domain helper)
- `src/app/(app)/recurring/page.tsx`
- Delete the `recurring-*` rules in `src/app/legacy/03-modals-and-home.css`, including `.recurring-page-shell > .recurring-sections > .recurring-layout`.

## Decomposition (`src/components/recurring/`)

| File | Content | Source |
| --- | --- | --- |
| `recurring-version-utils.ts` | Month helpers, `versionsByStart`, `openingVersionOf`, `nextAmountVersionOf`, `canRemoveAmountChange`, `canEditHistoryAmount`, `versionReportsRangeLabel`, `moneyFieldsChanged`, `versionToFormState`, `recurringCardAmountLine`, `isForeignCurrency` | lines 109–228 |
| `use-recurring-mutations.ts` | Create, update, add/remove version, delete; refetch | client body |
| `add-recurring-rule-modal.tsx` | "Add recurring rule" `Modal` + form | ~750–954 |
| `recurring-this-month-table.tsx` | "This month" entries `DataTable` | ~955–1008 |
| `recurring-rule-list.tsx` | Rule cards (`recurring-layout`) | ~1009–1054 |
| `recurring-rule-editor.tsx` | Edit `Modal`: rule fields, category, members | ~1055–1398 |
| `amount-timeline.tsx` | "Amount timeline" versions `DataTable` | ~1399–1553 |
| `recurring-confirm-dialog.tsx` | `RecurringConfirm` variants → `ConfirmationModal` | ~1554–1570 |

`recurring-page-client.tsx` stays the orchestrator, under 12 KB.

## Primitives

`PageHeader`, `Card`, `DataTable`, `MoneyAmount`, `Badge`, `Modal`, `ConfirmationModal`, `Field`, `Input`, `Select`, `CategoryPicker`, `Checkbox`/`Switch`, `MonthStepper` or the restyled `MonthPicker`, `StatusBanner` (foreign-currency / pending-FX), `EmptyState`.

## Invariants

- Amounts use `big.js`; no client float recompute.
- Start-month, amount-version, and settled-split semantics stay as covered by `tests/review/recurring-*.test.ts`.
- Category values stay workspace catalog UUIDs (`category-surfaces.spec.ts`, "recurring categories use stable catalog IDs").
- Foreign-currency rules show their FX disclosure; members scale to N.

## Done Means

- `npx playwright test tests/e2e/category-surfaces.spec.ts tests/e2e/accessibility.spec.ts` pass (`/recurring` is already in the accessibility list).
- `npm run test:instant` passes for the recurring route; `npm run test:review` passes.
- The builder created a rule, added and removed an amount change, edited a historical amount, deleted a rule through the confirmation, and checked 390×844, 1024, and 1280 px in solo and 2-member workspaces.
