# Slice 2 — Phase 4c Import

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-import`
- **Base branch:** `cursor/ui-reports`

## Files To Change

- `src/components/imports/import-preview-client.tsx`: 896 lines, 33,934 bytes.
- `src/app/(app)/transactions/page.tsx`, `src/app/(app)/transactions/layout.tsx`
- `src/components/transactions/transactions-page-frame.tsx` → `PageHeader`; `src/components/transactions/transactions-workflow-nav.tsx` → `LinkTabs`. These headers are shared with Review and History, so they change here first. Keep the pending-href optimistic state.
- `src/components/shared/import-source-cell.tsx`: rebuild on `Badge` (History reuses it).
- Delete the orphaned `import-check` and related rules from the legacy partials.

## Decomposition (`src/components/imports/`)

| File | Content | Source |
| --- | --- | --- |
| `import-format.ts` | `formatSavedAt`, `formatImportActivityRange`, `historyRowsHref`, `formatTemplateName`, `ownerKey`, `ownerLabel` | lines 102–168 |
| `use-import-save.ts` | `SaveState` / `PendingSave` / `SaveOutcome` state machine and fetch calls | client body |
| `import-upload-form.tsx` | "Import bank statement": `Dropzone`, account and owner `Select`, submit `Button` | ~546–599 |
| `import-detected-statement.tsx` | "Detected statement" `Card`, blocked-duplicate and "Here's what will happen" `StatusBanner`s | ~600–727 |
| `import-preview-rows.tsx` | `PreviewRows` → `DataTable` with right-aligned `MoneyAmount` | 169–242 |
| `import-save-outcome.tsx` | Saved/duplicate/error outcome with `ButtonLink`s into Review and History | ~728–794 |
| `saved-statements-list.tsx` | "Saved bank statements" library, owner filter (`SegmentedControl`), `DataTable` / mobile cards | ~795–896 |

`import-preview-client.tsx` stays the orchestrator, under 10 KB.

## Primitives

`PageHeader`, `LinkTabs`, `Dropzone`, `Field`, `Select`, `Button`, `ButtonLink`, `Card`, `StatusBanner`, `DataTable`, `MoneyAmount`, `Badge`, `EmptyState`, `SkeletonTable`.

## Invariants

- A duplicate file stays blocked with its explanation. The statement-owner rules covered by `tests/review/import-account-owner.test.ts` are unchanged.
- All five save states stay reachable. Review and History links keep their deep-link query params.
- The Transactions title and tabs share one row, and switching tabs does not move or resize them (`transactions-header.spec.ts`).
- The `transactions-shell` / `transactions-import-content` test ids stay. Import still scrolls as a document; it is not height-locked.

## Done Means

- `npx playwright test tests/e2e/transactions-header.spec.ts tests/e2e/transactions-navigation.spec.ts tests/e2e/accessibility.spec.ts` pass.
- `npm run test:instant` passes for the import, review, and all-transactions routes (all three use the shared header).
- The builder imported one CSV and one XLSX statement end to end, re-uploaded one, and saw the duplicate block. They followed the Review link, checked the saved-statements filter in solo and 2-member workspaces, and repeated this at 390×844 and 1280 px.
