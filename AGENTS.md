<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# HomeBooks Frontend, Design System & Next.js 16 Rules

Authoritative standards for all coding agents working on HomeBooks. Refer to `docs/superpowers/plans/2026-12-04-ui-redesign.md` for the UI/UX redesign blueprint and `docs/general-design.md` for product and data architecture.

## 1. Product & Domain Guardrails

- **Household flexibility:** HomeBooks serves single-person workspaces and multi-member households (couples/families) tracking expenses, income, recurring entries, shared settlements, and investments from CSV/XLSX exports.
- **Dynamic membership:** Never assume 2 members or hardcode member names. A 1-member workspace is complete and valid—never frame it as incomplete setup (Settlements must render a calm explanatory `<EmptyState />`).
- **Decimal-safe math:** Perform all currency and FX calculations with `big.js`. Never recompute server totals or valuations with client-side floating-point JS.
- **Explicit financial trust cues:** Never hide or auto-dismiss data-completeness or valuation warnings. Partial-month notices ("Based on reviewed transactions"), pending FX disclosures (`describePendingFx`), and stale investment snapshots (>45 days) must remain visible and persistent wherever affected totals appear.

## 2. UI/UX Design System & Styling Standards

- **Tailwind CSS v4 + semantic tokens:** Style all new and migrated UI with Tailwind v4 backed by semantic CSS custom properties (`--bg-canvas`, `--bg-surface`, `--bg-subtle`, `--border-default`, `--border-strong`, `--text-primary`, `--text-muted`, `--text-caption`, `--accent-primary`, `--accent-hover`, `--accent-soft`, `--accent-text`, `--status-*`, `--chart-1..6`).
- **Light mode first, dark-mode-ready:** **Never hardcode hex or `rgba()` palette colors** in new or migrated components (JSX or CSS). Always consume semantic tokens so dark mode can layer cleanly later.
- **No new global presentation CSS:** Do **not** add new presentation utility classes to `src/app/globals.css`. Existing legacy classes are frozen until migrated and retired in PR 9.
- **Typography & bidi numbers:** Load `Plus Jakarta Sans` + `Heebo` via `next/font/google` so Latin headings and Hebrew/mixed-direction merchant strings (`dir="auto"`) render cleanly. Isolate numeric values as LTR (`dir="ltr"`) and enforce `tabular-nums lining-nums` on all monetary figures, percentages, exchange rates, counts, and dates via `<MoneyAmount />`.
- **Semantic financial color discipline:**
  - Calm primary ink (`--text-primary`) for routine expenses and neutral outflows—never alarming red.
  - Positive emerald (`--status-positive-*`) for income, positive savings, portfolio gains, and complete states.
  - Crimson (`--status-negative-*`) only for negative net savings, losses, validation errors, and destructive actions.
  - Warm amber (`--status-warning-*`) for warnings, in-progress review counts, pending FX, and stale data.
  - **Never convey status or financial polarity by color alone**—always pair color with text, a `+`/`-` sign, or an icon.

## 3. Shared UI Components & Approved Libraries

- **Compose `src/components/ui/` first:** Every new or redesigned surface **must** compose primitives from `src/components/ui/` instead of duplicating raw styled markup:
  - Layout & display: `PageHeader`, `Card`, `KpiCard`, `MoneyAmount`, `Badge`, `StatusBanner`, `DataTable`, `EmptyState`, `Skeleton`
  - Navigation & controls: `Button`, `Tabs`, `SegmentedControl`, `MonthStepper`, `DropdownMenu`, `Tooltip`
  - Forms & overlays: `Field`, `Input`, `Select`, `Checkbox`, `Dropzone`, `Modal`, `Sheet`, `ConfirmationModal`
- **Single headless accessibility layer:** Use `react-aria-components` and `@internationalized/date` for interactive primitives (modals, popovers, menus, tabs, comboboxes, tooltips, date/month pickers). **Do NOT install `@radix-ui/*` or Headless UI.**
- **Approved UI packages:**
  - `tailwindcss` (v4), `clsx`, `tailwind-merge` (via `src/lib/cn.ts`), and `class-variance-authority`
  - `lucide-react` for UI icons (do not add ad-hoc inline SVGs except brand/provider marks)
  - `recharts` for interactive charts synchronized with drilldown filters, always paired with explicit container heights (zero CLS) and accessible text/table alternatives
  - `sonner` for transient feedback and Undo actions only—persistent warnings must use `<StatusBanner />`

## 4. Next.js 16 & Front-End Architecture Rules

- **Server Components by default:** Keep `"use client"` pushed down to focused interactive leaf components. Do not grow or create monolithic client files; decompose complex screens into focused subcomponents.
- **Instant static shells (`cacheComponents: true`, `partialPrefetching: true`):** Every route under `src/app/(app)/` must render its `data-testid="*-shell"` synchronously outside `<Suspense>` and stream workspace data inside `<Suspense>` (`data-testid="*-content"`). Use layout-matched `<Skeleton />` fallbacks to prevent CLS.
- **Default `<Link>` prefetching (`docs/navigation-prefetch-audit.md`):** Always use standard `<Link href={...}>` defaults. Never add `prefetch={false}`, `prefetch={true}`, `router.prefetch()`, or custom hover/focus prefetch wrappers.
- **URL-driven view & filter state:** Drive period, view, and filter switches via `searchParams` + `useOptimistic` + `useTransition` rather than `<form method="GET">` full-page reload buttons.
- **Review workspace invariants (`docs/review-workspace-spec.md`):**
  - Never lock `.app-shell` or `.page-shell` to `100dvh` and never break `.app-main-scroll` overflow behavior.
  - Keep `(max-width: 960px)` as the single Review wide-vs-stacked breakpoint, subscribed via `useSyncExternalStore` + `matchMedia` (server snapshot `stacked = false`).
  - Preserve one-panel-one-save (`isBatching = selectedIds.length >= 2`), scrolling `.review-detail-body` with a non-sticky sibling footer, keyboard review shortcuts, and `.app-mobile-nav` clearance on stacked viewports.

## 5. Accessibility, Motion & Verification Gates

- **WCAG 2.1 AA:** Maintain zero `serious` or `critical` `axe-core` violations (`tests/e2e/accessibility.spec.ts`), visible `:focus-visible` rings, semantic landmarks and table headers (`<th>` / `scope`), and full keyboard navigation.
- **Motion & transparency preferences:** Respect `prefers-reduced-motion: reduce` (disable translations/transforms) and `prefers-reduced-transparency: reduce` (solid opaque `--bg-surface` fallback with `backdrop-filter: none` on fixed mobile and sticky bars).
- **Pre-PR verification gates:** Before opening or updating any implementation PR, run:

```bash
npm run lint
npx tsc --noEmit
npm run build
npm run test:review
```

- When routes, shells, or UI primitives change, also run the relevant Playwright E2E suites (`tests/e2e/accessibility.spec.ts`, affected feature specs such as `review-workflow.spec.ts`, `report-drilldown.spec.ts`, `transactions-header.spec.ts`, `investment-update-sheet.spec.ts`) and `npm run test:instant`.
