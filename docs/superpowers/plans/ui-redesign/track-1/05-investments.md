# Slice 5 — Investments (Per-Row Bars + Asset Mix Chart)

Part of [Track 1 Completion Plan](../track-1-completion.md). The Asset Mix chart stays in Track 1, as Phase 5 of the [roadmap](../roadmap.md) requires.

- **Branch:** `cursor/ui-investments`
- **Base branch:** `cursor/ui-review-restyle`

## Files To Change

Every file here is under the 20,000-byte limit, so restyle in place. Split a file only if the restyle pushes it over the limit.

| File | Size | Change |
| --- | --- | --- |
| `src/components/investments/investment-overview.tsx` | 405 lines, 17,403 B | Restyle `ShareBar` on tokens; Asset Mix chart in the existing "Asset mix" section; `KpiCard` / `Card` sections |
| `src/components/investments/investment-holdings-board.tsx` | 501 lines, 17,878 B | `investment-positions-table` → `DataTable` |
| `src/components/investments/investment-update-sheet.tsx` | 464 lines, 16,710 B | `@/components/shared/modal` → `ui/sheet`, `Dropzone`, preview `DataTable` |
| `src/components/investments/investments-page-client.tsx` | 400 lines, 14,918 B | `PageHeader`, `Tabs`, `StatusBanner` |
| `src/components/investments/investment-account-tiles.tsx` | 217 lines | `KpiCard` / `Card` |
| `src/app/(app)/investments/page.tsx` | 55 lines | Keep `investments-shell` / `investments-content` |
| `src/app/legacy/07-pickers-and-investments.css` | — | Delete the investment rules this slice orphans |

If a file trips the hook, extract in this order: from `investment-overview.tsx` the account and owner breakdown lists (`allocation-breakdown-list.tsx`); from the board the row and mobile card (`holdings-table-row.tsx`); from the sheet the preview table (`investment-update-preview-table.tsx`).

## `ShareBar` Stays

`ShareBar` (`investment-overview.tsx` lines 31–41) is a per-row inline bar, used for positions (201), accounts (328), and owners (367, 389). It is not an asset-mix chart, and replacing it would remove per-row information. Keep it on every row, restyled on tokens (`--chart-*` / asset-class colors, no raw hex).

## New File

- `asset-mix-chart.tsx`: `"use client"` recharts donut or bar by asset class, built from the server's `report.assetMix` (`buildAssetMix` in `src/features/investments/reporting.ts`). It goes in the existing "Asset mix" section (`investment-overview.tsx` ~86–124) and replaces only that section's CSS stacked bar (`investment-mix-bar`, `role="img"`). Keep the legend list below it as the accessible fallback with the same percentages, and keep its click-to-filter (`onFilterHoldingsByAssetClass`); clicking a chart segment filters the same way. Explicit height, `--chart-*` colors, a matching `SkeletonChart`, and `isAnimationActive={false}` under reduced motion.

## Primitives

`PageHeader`, `Tabs`, `KpiCard`, `MoneyAmount`, `Badge`, `StatusBanner`, `Card`, `DataTable`, `Sheet`, `Dropzone`, `Field`, `Select`, `Tooltip`, `EmptyState`, `SkeletonChart`, `SkeletonTable`.

## Invariants

- The chart and the per-row bars use the server's `portfolioSharePct` and valuations (`report.assetMix` for the chart). Do not recompute shares or totals in client floating point.
- Snapshots older than 45 days show a persistent warning `StatusBanner` with text, not color alone.
- Owner breakdowns scale to N members; a solo workspace hides owner splits calmly.
- The positions table in the update sheet stays within the sheet width (`investment-update-sheet.spec.ts`).

## Done Means

- `playwright test tests/e2e/investment-update-sheet.spec.ts tests/e2e/accessibility.spec.ts` pass with 0 skipped. Add `/investments` to the accessibility route list.
- `npm run test:instant` passes for the investments route.
- The builder uploaded a snapshot through the sheet, saw the Asset Mix chart and its legend list agree, clicked a segment and a legend row and saw holdings filter, saw a `ShareBar` on every position, account, and owner row, saw the stale warning with the seeded snapshot older than 45 days, and checked 390×844 and 1280 px in solo and 2-member workspaces.
