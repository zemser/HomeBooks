# Slice 1 — Phase 4b Reports

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-reports`
- **Base branch:** `cursor/ui-browser-verification`

## Files To Change

- `src/app/(app)/reports/page.tsx`: 685 lines, 26,952 bytes, already over the 20,000-byte limit. Keep only the page, the `reports-shell`, `<Suspense>`, and `ReportsData` data loading.
- `src/features/reporting/report-toolbar.tsx`: replace the custom React Aria `Menu`/`Popover` Download menu with `DropdownMenu`, the `MonthPicker` with `MonthStepper`, and the Month/Year switch with `SegmentedLinkControl`. Keep the `useOptimistic` + `useTransition` URL updates.
- `src/features/reporting/report-drilldown.tsx`, `src/features/reporting/report-line-items-table.tsx`: move to `DataTable`, `Badge`, and `MoneyAmount`.
- `src/app/legacy/06-errors-reports-and-responsive.css`: delete the report rules this slice orphans (`report-menu-popover`, `year-report-table`, ...).

## New Files (`src/components/reports/`)

| File | Content | Source |
| --- | --- | --- |
| `period-summary-section.tsx` | Tiered `KpiCard` grid, Savings Rate `Badge`, trust `StatusBanner`s | `PeriodSummarySection` (lines 68–148) |
| `advanced-monthly-reporting.tsx` | Collapsible Advanced/FX metadata | `AdvancedMonthlyReporting` (149–203) |
| `year-report-view.tsx` | Year layout, 12-month table | `YearReportView` (204–356) |
| `month-report-view.tsx` | Month layout around `ReportDrilldown` | Month JSX in `ReportsData` (from line 428) |
| `month-category-chart.tsx` | `"use client"` recharts: category bars + scope split | new |
| `year-trend-chart.tsx` | `"use client"` recharts: 12-month grouped bars + savings line | new |

Move `buildYearExportHref` into `src/features/reporting/export.ts`. Every file stays under 12 KB.

## Primitives

`PageHeader`, `SegmentedLinkControl`, `MonthStepper`, `DropdownMenu`, `KpiCard`, `MoneyAmount`, `Badge`, `StatusBanner`, `Card`, `DataTable`, `Tooltip` (FX provenance), `SkeletonKpiGrid`, `SkeletonChart`, `EmptyState`.

## Chart Rules

- The server computes totals with `big.js`. Charts convert values to numbers for geometry only; labels and tooltips use the server-formatted strings.
- Use explicit container heights (`h-72`) and a matching `SkeletonChart` fallback. Colors come from `var(--chart-1..6)`.
- Every chart has a visible accessible table or list with the same numbers. The chart is never the only way to reach a drilldown.
- Clicking a month category sets the same `SLICE_PARAMS` query as `ReportDrilldown`, so the chart, list, and URL stay in sync and survive reload.
- Under `prefers-reduced-motion: reduce`, set `isAnimationActive={false}`.

## Invariants

- The `reports-shell` / `reports-content` test ids, the `view`, `month`, `mode`, and slice params, and the export URLs stay unchanged.
- The Download button's accessible name stays exactly `Download` (checked by `accessibility.spec.ts`).
- No `unstable value` / `blocking-prerender` console errors (checked by `report-export.spec.ts`).
- Partial-month and `describePendingFx` notices stay visible in both views.

## Done Means

- `npx playwright test tests/e2e/report-drilldown.spec.ts tests/e2e/report-export.spec.ts tests/e2e/accessibility.spec.ts` pass. Add `/reports` (Month view) to the accessibility route list.
- `npm run test:instant` passes, including the `reports` route.
- At 390×844 and 1280 px, the builder saw both charts render, clicked a Month category, watched the drilldown filter, reloaded, and saw the filter persist. The Year chart shows 12 months and the savings line.
- No new file exceeds 20,000 bytes; `page.tsx` is under 8 KB.
