# Slice 5 — Phase 5 Investments

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-investments`
- **Base branch:** `cursor/ui-review`

## Files To Change

| File | Size | Change |
| --- | --- | --- |
| `src/components/investments/investment-overview.tsx` | 405 lines, 17,403 B | Replace the CSS `ShareBar` (lines 31–41, used at 201/328/367/389) with a recharts Asset Mix; split out sections |
| `src/components/investments/investment-holdings-board.tsx` | 501 lines, 17,878 B | `investment-positions-table` → `DataTable`; extract row and mobile-card components |
| `src/components/investments/investment-update-sheet.tsx` | 464 lines, 16,710 B | `@/components/shared/modal` → `ui/sheet`, `Dropzone`, preview `DataTable` |
| `src/components/investments/investments-page-client.tsx` | 400 lines, 14,918 B | `PageHeader`, `Tabs`, `StatusBanner` |
| `src/components/investments/investment-account-tiles.tsx` | 217 lines | `KpiCard` / `Card` |
| `src/app/(app)/investments/page.tsx` | 55 lines | Keep `investments-shell` / `investments-content` |
| `src/app/legacy/07-pickers-and-investments.css` | — | Delete the investment rules |

## New Files (`src/components/investments/`)

- `asset-mix-chart.tsx`: `"use client"` recharts donut or bar by asset class, explicit height, `--chart-*` colors, and an accessible table fallback with the same percentages.
- `allocation-breakdown-list.tsx`: account and owner breakdown lists split out of `investment-overview.tsx`.
- `holdings-table-row.tsx`: holdings row and mobile card split out of the board.
- `investment-update-preview-table.tsx`: preview table split out of the update sheet.

## Primitives

`PageHeader`, `Tabs`, `KpiCard`, `MoneyAmount`, `Badge`, `StatusBanner`, `Card`, `DataTable`, `Sheet`, `Dropzone`, `Field`, `Select`, `Tooltip`, `EmptyState`, `SkeletonChart`, `SkeletonTable`.

## Invariants

- The chart uses the server's `portfolioSharePct` and valuations. Do not recompute shares or totals in client floating point.
- Snapshots older than 45 days show a persistent warning `StatusBanner` with text, not color alone.
- Owner breakdowns scale to N members; a solo workspace hides owner splits calmly.
- The positions table in the update sheet stays within the sheet width (`investment-update-sheet.spec.ts`).

## Done Means

- `npx playwright test tests/e2e/investment-update-sheet.spec.ts tests/e2e/accessibility.spec.ts` pass. Add `/investments` to the accessibility route list.
- `npm run test:instant` passes for the investments route.
- The builder uploaded a snapshot through the sheet, saw the Asset Mix chart and its fallback table agree, saw the stale warning with a snapshot older than 45 days, and checked 390×844 and 1280 px in solo and 2-member workspaces.
