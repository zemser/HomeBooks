# Slice 6 — Recurring

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-recurring`
- **Base branch:** `cursor/ui-investments`

## Files To Change

- `src/components/recurring/recurring-page-client.tsx`: 1,570 lines, 58,834 bytes, over the limit, so it must be split. It imports `@/components/shared/{modal,confirmation-modal,currency-input}` and `@/components/workspaces/category-select`.
- `src/components/recurring/normalization-mode-select.tsx` → `ui/select`
- `src/components/shared/currency-input.tsx`: rebuild on `ui/input` (keep it as a domain helper)
- `src/app/(app)/recurring/page.tsx`
- Delete the `recurring-*` rules in `src/app/legacy/03-modals-and-home.css`, including `.recurring-page-shell > .recurring-sections > .recurring-layout`.

## Commits

1. **Extract** presentational sections, with no markup or class change, until the client is under 20,000 bytes.
2. **Restyle** onto primitives, switch to `CategoryPicker` and `ui/modal` / `ui/confirmation-modal`, and delete the orphaned legacy rules.

## Extraction Candidates (`src/components/recurring/`, in order)

| File | Content | Source |
| --- | --- | --- |
| `recurring-rule-editor.tsx` | Edit `Modal`: rule fields, category, members | ~1055–1398 |
| `add-recurring-rule-modal.tsx` | "Add recurring rule" `Modal` + form | ~750–954 |
| `amount-timeline.tsx` | "Amount timeline" versions `DataTable` | ~1399–1553 |
| `recurring-version-utils.ts` | Month helpers, `versionsByStart`, `openingVersionOf`, `nextAmountVersionOf`, `canRemoveAmountChange`, `canEditHistoryAmount`, `versionReportsRangeLabel`, `moneyFieldsChanged`, `versionToFormState`, `recurringCardAmountLine`, `isForeignCurrency` | 109–228 |
| `recurring-this-month-table.tsx` | "This month" entries `DataTable` | ~955–1008 |
| `recurring-rule-list.tsx` | Rule cards (`recurring-layout`) | ~1009–1054 |
| `recurring-confirm-dialog.tsx` | `RecurringConfirm` variants → `ConfirmationModal` | ~1554–1570 |

Move create, update, version, and delete calls into `use-recurring-mutations.ts` only if the orchestrator is still over 20,000 bytes after the extracts above.

## Primitives

`PageHeader`, `Card`, `DataTable`, `MoneyAmount`, `Badge`, `Modal`, `ConfirmationModal`, `Field`, `Input`, `Select`, `CategoryPicker`, `Checkbox`/`Switch`, `MonthStepper` or the restyled `MonthPicker`, `StatusBanner` (foreign-currency / pending-FX), `EmptyState`.

## Invariants

- Amounts use `big.js`; no client float recompute.
- Start-month, amount-version, and settled-split semantics stay as covered by `tests/review/recurring-*.test.ts`.
- Category values stay workspace catalog UUIDs (`category-surfaces.spec.ts`, "recurring categories use stable catalog IDs").
- Foreign-currency rules show their FX disclosure; members scale to N.

## Done Means

- `playwright test tests/e2e/category-surfaces.spec.ts tests/e2e/accessibility.spec.ts` pass with 0 skipped (`/recurring` is already in the accessibility list).
- `npm run test:instant` passes for the recurring route; `npm run test:review` passes.
- `rg -n "category-select|shared/(modal|confirmation-modal)" src/components/recurring` prints nothing.
- The builder created a rule, added and removed an amount change, edited a historical amount, deleted a rule through the confirmation, and checked 390×844, 1024, and 1280 px in solo and 2-member workspaces.
