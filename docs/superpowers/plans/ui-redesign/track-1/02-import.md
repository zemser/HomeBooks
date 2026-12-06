# Slice 2 — Import + Shared Transactions Header

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-import`
- **Base branch:** `cursor/ui-reports`

## Files To Change

- `src/components/imports/import-preview-client.tsx`: 896 lines, 33,934 bytes, over the limit, so it must be split.
- `src/app/(app)/transactions/page.tsx`, `src/app/(app)/transactions/layout.tsx`
- `src/components/transactions/transactions-page-frame.tsx` → `PageHeader`; `src/components/transactions/transactions-workflow-nav.tsx` → `LinkTabs`. These headers are shared with Review and History, so they change here first. Keep the pending-href optimistic state.
- `src/components/shared/import-source-cell.tsx`: rebuild on `Badge` (History reuses it).
- Legacy partials: delete the `import-check`, transactions-header, and related rules this slice orphans.

## Commits

1. **Extract** presentational sections from `import-preview-client.tsx`, with no markup or class change, until it is under 20,000 bytes.
2. **Restyle** onto primitives and delete the orphaned legacy rules.

## Extraction Candidates (`src/components/imports/`, in order)

| File | Content | Source |
| --- | --- | --- |
| `saved-statements-list.tsx` | "Saved bank statements" library, owner filter (`SegmentedControl`), `DataTable` / mobile cards | ~795–896 |
| `import-detected-statement.tsx` | "Detected statement" `Card`, blocked-duplicate and "Here's what will happen" `StatusBanner`s | ~600–727 |
| `import-save-outcome.tsx` | Saved/duplicate/error outcome with `ButtonLink`s into Review and History | ~728–794 |
| `import-preview-rows.tsx` | `PreviewRows` → `DataTable` with right-aligned `MoneyAmount` | 169–242 |
| `import-upload-form.tsx` | "Import bank statement": `Dropzone`, account and owner `Select`, submit `Button` | ~546–599 |
| `import-format.ts` | `formatSavedAt`, `formatImportActivityRange`, `historyRowsHref`, `formatTemplateName`, `ownerKey`, `ownerLabel` | 102–168 |

Move the save state machine into `use-import-save.ts` only if the orchestrator is still over 20,000 bytes after the extracts above.

## Primitives

`PageHeader`, `LinkTabs`, `Dropzone`, `Field`, `Select`, `Button`, `ButtonLink`, `Card`, `StatusBanner`, `DataTable`, `MoneyAmount`, `Badge`, `EmptyState`, `SkeletonTable`.

## Invariants

- A duplicate file stays blocked with its explanation. The statement-owner rules covered by `tests/review/import-account-owner.test.ts` are unchanged. The slice 0 seed script relies on the duplicate block for idempotency.
- All five save states stay reachable. Review and History links keep their deep-link query params.
- The Transactions title and tabs share one row, and switching tabs does not move or resize them (`transactions-header.spec.ts`).
- The `transactions-shell` / `transactions-import-content` test ids stay. Import still scrolls as a document; it is not height-locked.

## Done Means

- `playwright test tests/e2e/transactions-header.spec.ts tests/e2e/transactions-navigation.spec.ts tests/e2e/accessibility.spec.ts` pass with 0 skipped.
- `npm run test:instant` passes for the import, review, and all-transactions routes (all three use the shared header).
- The builder imported one CSV and one XLSX statement end to end, re-uploaded one, and saw the duplicate block. They followed the Review link, checked the saved-statements filter in solo and 2-member workspaces, and repeated this at 390×844 and 1280 px.
