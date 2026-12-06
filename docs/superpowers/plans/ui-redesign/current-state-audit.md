# Current-State UI & Frontend Audit

Part of [HomeBooks UI/UX Redesign Plan](../2026-12-04-ui-redesign.md).

The current application delivers strong financial mechanics (decimal-safe FX valuation, partial-month completeness, line-item drilldowns, RLS isolation, instant static shells), but the presentation layer has accumulated structural drift:

## Shared Component Gap

- `src/components/shared/` contains only **4 files**: `modal.tsx`, `confirmation-modal.tsx`, `currency-input.tsx`, and `import-source-cell.tsx`.
- Visual consistency relies on **1,238 raw CSS class occurrences** spread across feature pages and components (`.card`, `.button`, `.badge`, `.summary-strip`, `.status`, `.data-table`, `.stack`, `.field`, etc.) rather than typed, composable React primitives.
- Two separate category pickers exist in parallel: `src/components/workspaces/category-combobox.tsx` (`CategoryCombobox`) and `src/components/workspaces/category-select.tsx` (`CategorySelect`).

## Styling Architecture Gap

- All styles live in a single **5,268-line** stylesheet (`src/app/globals.css`, ~97 KB / ~24k tokens).
- Tokenization is minimal: only **9 CSS custom properties** exist in `:root` (`--background`, `--surface`, `--surface-strong`, `--border`, `--text`, `--muted`, `--accent`, `--accent-soft`, `--warning`), alongside **35 hardcoded hex colors** and **56 hardcoded `rgba()` values**.
- `docs/general-design.md` specifies `Tailwind + React components` as the core UI stack, yet Tailwind CSS is not installed in `package.json`.

## Monolithic Client & Page Components

Several primary screens concentrate layout, state management, form validation, modals, and table rendering in single oversized files (all well over the 5,000-token context limit):

- `src/components/expenses/review-queue-client.tsx` — **2,603 lines** (~27k tokens)
- `src/components/expenses/expenses-page-client.tsx` — **1,784 lines** (~17k tokens; also has pre-existing `react-hooks/refs` lint errors)
- `src/components/recurring/recurring-page-client.tsx` — **1,570 lines** (~15k tokens)
- `src/components/settings/settings-page-client.tsx` — **983 lines** (~8.5k tokens; also has pre-existing `window.location.assign` lint warning)
- `src/components/imports/import-preview-client.tsx` — **896 lines** (~8.5k tokens)
- `src/app/(app)/reports/page.tsx` — **685 lines** (~6.7k tokens)

## Visual, Navigation & UX Gaps

- **Typography:** Uses the OS default system sans-serif stack (`ui-sans-serif, system-ui, ...`) with no webfont pairing for Latin + Hebrew (`dir="auto"`) merchant descriptions and no shared tabular-numerals enforcement component.
- **Iconography:** No icon library is installed; the codebase relies on **11 ad-hoc inline SVGs** across date pickers, history chevrons, and auth marks, leaving desktop sidebar links and mobile bottom navigation tabs completely text-only (`src/components/app-shell/app-shell-client.tsx`, `src/components/app-shell/nav.ts`).
- **Data visualization:** No charting library is installed. Monthly and yearly reports in `src/app/(app)/reports/page.tsx` are table-and-strip only; the only visual bar in the app is a raw CSS width bar (`.investment-share-bar`) in `src/components/investments/investment-overview.tsx`.
- **Inconsistent controls:** Three different tab/view switcher patterns (`transactions-workflow-nav.tsx`, `.segmented` in `src/features/reporting/report-toolbar.tsx`, and local tab buttons on Investments) and three different month selection patterns—including a legacy `<form method="GET">` with an explicit **Load month** submit button on Home (`src/app/(app)/page.tsx`) versus instant client-transition steppers in `src/features/reporting/report-toolbar.tsx` and `src/components/expenses/history-month-nav.tsx`.
- **Flat KPI hierarchy:** `.summary-strip` grids give identical visual weight to primary financial totals (Income, Total Spending, Net Savings) and secondary operational counts (transaction counts, pending rows, uncategorized items).
