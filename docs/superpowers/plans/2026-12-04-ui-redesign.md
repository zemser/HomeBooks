# HomeBooks UI/UX Redesign & Design System Plan

## 1. Header & Goals

**Product.** HomeBooks is a private financial workspace for a single person or household (couple or family) tracking expenses, income, recurring items, shared settlements, and investments from CSV/XLSX account exports.

**Objective.** Modernize HomeBooks to the standard of contemporary personal-finance applications—calm neutral canvas, crisp typographic and visual hierarchy, tabular numeric readability, interactive data visualization, and trustworthy completeness/FX status cues—while establishing a shared React UI component library, Tailwind CSS v4 backed by semantic design tokens, and Next.js 16 App Router best practices.

**Scope split.** Execution is deliberately separated into two sequential tracks so visual/engineering standards land cleanly before higher-level information architecture shifts:

- **Track 1 — Design Standards, Shared Component Library & Visual Redesign.** Executed through 9 stacked PRs (`PR 1` through `PR 9`). Establishes `AGENTS.md` frontend rules, Tailwind v4 + design tokens, `src/components/ui/` primitives, modernized App Shell and Auth screens, redesigned Home, Reports, Transactions, Investments, Recurring, Settlements, and Settings surfaces, decomposition of monolithic client components, and retirement of migrated legacy CSS from `src/app/globals.css`. Preserves existing routes, domain APIs, instant static shells, and Review workspace invariants.
- **Track 2 — Follow-Up UX & Information Architecture Refactor.** Scoped to execute after Track 1 standards land. Introduces cross-domain Home surfaces (investments snapshot, recurring completeness cues, guided Monthly Close checklist), a unified global `+ Add / Import` entry point, and refined top-level navigation grouping.

---

## 2. Current-State UI & Frontend Audit

The current application delivers strong financial mechanics (decimal-safe FX valuation, partial-month completeness, line-item drilldowns, RLS isolation, instant static shells), but the presentation layer has accumulated structural drift:

### Shared component gap
- `src/components/shared/` contains only **4 files**: `modal.tsx`, `confirmation-modal.tsx`, `currency-input.tsx`, and `import-source-cell.tsx`.
- Visual consistency relies on **1,238 raw CSS class occurrences** spread across feature pages and components (`.card`, `.button`, `.badge`, `.summary-strip`, `.status`, `.data-table`, `.stack`, `.field`, etc.) rather than typed, composable React primitives.
- Two separate category pickers exist in parallel: `src/components/workspaces/category-combobox.tsx` (`CategoryCombobox`) and `src/components/workspaces/category-select.tsx` (`CategorySelect`).

### Styling architecture gap
- All styles live in a single **5,268-line** stylesheet (`src/app/globals.css`).
- Tokenization is minimal: only **9 CSS custom properties** exist in `:root` (`--background`, `--surface`, `--surface-strong`, `--border`, `--text`, `--muted`, `--accent`, `--accent-soft`, `--warning`), alongside **35 hardcoded hex colors** and **56 hardcoded `rgba()` values**.
- `docs/general-design.md` specifies `Tailwind + React components` as the core UI stack, yet Tailwind CSS is not installed in `package.json`.

### Monolithic client & page components
Several primary screens concentrate layout, state management, form validation, modals, and table rendering in single oversized files:
- `src/components/expenses/review-queue-client.tsx` — **2,603 lines**
- `src/components/expenses/expenses-page-client.tsx` — **1,784 lines**
- `src/components/recurring/recurring-page-client.tsx` — **1,570 lines**
- `src/components/settings/settings-page-client.tsx` — **983 lines**
- `src/components/imports/import-preview-client.tsx` — **896 lines**
- `src/app/(app)/reports/page.tsx` — **685 lines**

### Visual, navigation & UX gaps
- **Typography:** Uses the OS default system sans-serif stack (`ui-sans-serif, system-ui, ...`) with no webfont pairing for Latin + Hebrew (`dir="auto"`) merchant descriptions and no shared tabular-numerals enforcement component.
- **Iconography:** No icon library is installed; the codebase relies on **11 ad-hoc inline SVGs** across date pickers, history chevrons, and auth marks, leaving desktop sidebar links and mobile bottom navigation tabs completely text-only (`src/components/app-shell/app-shell-client.tsx`, `src/components/app-shell/nav.ts`).
- **Data visualization:** No charting library is installed. Monthly and yearly reports in `src/app/(app)/reports/page.tsx` are table-and-strip only; the only visual bar in the app is a raw CSS width bar (`.investment-share-bar`) in `src/components/investments/investment-overview.tsx`.
- **Inconsistent controls:** Three different tab/view switcher patterns (`transactions-workflow-nav.tsx`, `.segmented` in `src/features/reporting/report-toolbar.tsx`, and local tab buttons on Investments) and three different month selection patterns—including a legacy `<form method="GET">` with an explicit **Load month** submit button on Home (`src/app/(app)/page.tsx`) versus instant client-transition steppers in `src/features/reporting/report-toolbar.tsx` and `src/components/expenses/history-month-nav.tsx`.
- **Flat KPI hierarchy:** `.summary-strip` grids give identical visual weight to primary financial totals (Income, Total Spending, Net Savings) and secondary operational counts (transaction counts, pending rows, uncategorized items).

---

## 3. Modern Fintech Design System (UI/UX Pro Max Standards)

### 3.1 Theme Direction & Color Tokens

HomeBooks evolves its existing `#275d4c` brand mark into a crisper, contemporary fintech palette—removing warm beige muddiness in favor of a calm neutral alabaster-slate canvas, pure white elevated cards, hairline borders, and a deep forest emerald primary accent.

| Role | CSS Variable | Light Value | Usage |
| --- | --- | --- | --- |
| Canvas | `--bg-canvas` | `#F7F8F6` | Page background, app shell backdrop |
| Surface | `--bg-surface` | `#FFFFFF` | Elevated cards, popovers, sheets, modals |
| Subtle surface | `--bg-subtle` | `#F1F5F3` | Inset panels, table headers, hover fills, segmented tracks |
| Default border | `--border-default` | `#E2E8E5` | Hairline card/table/input borders (`1px`) |
| Strong border | `--border-strong` | `#CBD5D0` | Hover borders, active control outlines, dividers |
| Primary ink | `--text-primary` | `#0F1714` | Headings, primary amounts, body copy |
| Muted ink | `--text-muted` | `#52605A` | Descriptions, secondary labels, table metadata |
| Caption ink | `--text-caption` | `#6E7C76` | Placeholders, timestamps, tertiary helper copy |
| Brand primary | `--accent-primary` | `#1B5E4B` | Primary CTA fill, active nav indicator, focus ring base |
| Brand hover | `--accent-hover` | `#14493A` | Primary CTA hover/pressed state |
| Brand soft | `--accent-soft` | `#E6F4EF` | Active nav pill fill, selected chip background |
| Brand active text | `--accent-text` | `#0F3D30` | Text and icons rendered on `--accent-soft` |

#### Semantic Financial Tokens
All status and financial-delta tokens meet WCAG 2.1 AA contrast (`>= 4.5:1` for normal text, `>= 3:1` for large text and UI components) and **must always pair color with text, sign (`+`/`-`), or an icon—never color alone**.

| Financial Meaning | Text Token | Surface Token | Border Token | Rule |
| --- | --- | --- | --- | --- |
| Positive / Income / Gains / Complete | `--status-positive-text: #157A54` | `--status-positive-bg: #E8F6F0` | `--status-positive-border: #B7E4D0` | Positive savings, inflows, portfolio gains, complete month |
| Neutral Outflow / Routine Expense | `--text-primary: #0F1714` | `--bg-surface: #FFFFFF` | `--border-default: #E2E8E5` | Routine spending uses calm primary ink—never alarming red |
| Negative / Deficit / Loss / Destructive / Error | `--status-negative-text: #C23B3B` | `--status-negative-bg: #FDF2F2` | `--status-negative-border: #F5C6C6` | Negative savings, portfolio losses, validation errors, delete actions |
| Warning / In-Progress / Pending FX / Stale | `--status-warning-text: #9A6700` | `--status-warning-bg: #FEF6E2` | `--status-warning-border: #F4DC9E` | Partial-month review counts, pending FX conversion, stale holdings (>45d) |

#### Categorical Chart Palette
Six harmonized, perceptually distinct tones for multi-member spending scopes, category breakdowns, and investment asset classes (ordered so solo and 2-member households get maximum contrast first):

| Token | Hex | Primary Use |
| --- | --- | --- |
| `--chart-1` | `#1B5E4B` | Emerald (Shared / Primary series / Equities) |
| `--chart-2` | `#3B6EA5` | Slate Blue (Member 1 / Income comparison / Bonds) |
| `--chart-3` | `#C98A2C` | Amber Ochre (Member 2 / Cash & Money Market) |
| `--chart-4` | `#C4634D` | Terracotta (Member 3 / Real Estate / Secondary category) |
| `--chart-5` | `#7C5A99` | Plum (Member 4 / Alternative / Additional category) |
| `--chart-6` | `#2A8C82` | Teal (Additional member / Other asset class) |

### 3.2 Light Mode First, Dark-Mode-Ready Architecture
- Track 1 ships a refined light theme (`color-scheme: light`) as the sole active palette.
- Every UI primitive and feature surface consumes semantic CSS custom properties exposed through Tailwind v4 `@theme inline` tokens (e.g. `bg-canvas`, `bg-surface`, `bg-subtle`, `border-default`, `text-primary`, `text-muted`, `bg-accent-primary`).
- No component may hardcode hex or `rgba()` palette colors in JSX or CSS modules. A future dark-mode PR can layer `:root[data-theme="dark"]` or `@media (prefers-color-scheme: dark)` overrides on the semantic tokens without modifying component markup.

### 3.3 Typography & Numeric Formatting
- **Font pairing:** Load `Plus Jakarta Sans` (weights `400`, `500`, `600`, `700`) and `Heebo` (weights `400`, `500`, `600`, `700`) via `next/font/google` in `src/app/layout.tsx`, attaching `--font-jakarta` and `--font-heebo` on `<html>`.
  - `--font-sans: var(--font-jakarta), var(--font-heebo), ui-sans-serif, system-ui, sans-serif;`
  - `Plus Jakarta Sans` provides clean geometric clarity for Latin headings and numbers; `Heebo` ensures crisp fallback rendering for Hebrew merchant names, bank descriptions, and `dir="auto"` cells without system-font jarring.
- **Strict tabular numerals:** All monetary values, percentages, exchange rates, counts, and dates use `font-variant-numeric: tabular-nums lining-nums` (`tabular-nums lining-nums`), enforced structurally through the shared `<MoneyAmount />` component.
- **Type scale & hierarchy:**
  - Page title: `24px–28px` (`1.5rem–1.75rem`), `font-semibold`/`font-bold`, `tracking-[-0.025em]`, `leading-tight`.
  - Section heading: `16px–18px` (`1rem–1.125rem`), `font-semibold`, `tracking-[-0.015em]`.
  - Tier-1 KPI figure: `28px–32px` (`1.75rem–2rem`), `font-semibold`, `tracking-[-0.03em]`, `tabular-nums`.
  - Tier-2 KPI figure: `20px–22px` (`1.25rem–1.375rem`), `font-semibold`, `tabular-nums`.
  - Body / table cell: `14px` (`0.875rem`), `leading-5`.
  - Metadata / label / eyebrow: `12px–13px` (`0.75rem–0.8125rem`), `font-medium`, muted ink.

### 3.4 Data Visualization, Feedback & Motion
- **Interactive charts (`recharts`):**
  - Reports Month view: Category spending horizontal bar chart and Spending Scope distribution chart, both interactive and synchronized with `ReportDrilldown` URL slice filters (`kind`, `member`, `category`).
  - Reports Year view: 12-month Income vs. Expenses grouped bar chart with Savings trend line overlay, plus clickable month selection.
  - Investments Overview: Interactive Asset Mix donut/stacked breakdown synced with holdings table asset-class filters.
  - Charts render inside responsive containers with explicit heights (zero CLS), accessible tooltips formatted with workspace currency/tabular numerals, and screen-reader-accessible summary tables alongside or underneath.
- **Loading skeletons:** Replace generic spinners or blank fallbacks in `RouteDataFallback` with layout-matched `<Skeleton />` compositions so streaming `<Suspense>` boundaries cause zero cumulative layout shift (CLS).
- **Notifications & trust cues:**
  - Use `sonner` (`<Toaster />`) exclusively for transient feedback (saved classification + Undo button, copied link, recurring rule created, export started).
  - Use inline `<StatusBanner />` for persistent financial-trust states that must never auto-dismiss: partial-month unreviewed transactions, pending FX conversions (`describePendingFx`), stale investment snapshots (>45 days), and single-member settlement guidance.
- **Motion & transparency accessibility:**
  - Standard micro-transitions (`150ms–180ms`, `cubic-bezier(0.23, 1, 0.32, 1)`).
  - Respect `@media (prefers-reduced-motion: reduce)` by disabling transforms/translations and keeping instant or minimal opacity transitions.
  - Respect `@media (prefers-reduced-transparency: reduce)` on translucent mobile chrome (fixed mobile bottom bar, sticky headers, batch action bar) by switching to solid `--bg-surface` with `backdrop-filter: none`.

---

## 4. Approved Tech Stack & Architectural Invariants

### 4.1 Approved Library Additions
| Package | Purpose |
| --- | --- |
| `tailwindcss` (v4), `@tailwindcss/postcss` | Utility-first styling + `@theme` CSS token integration |
| `clsx`, `tailwind-merge` | Deterministic class composition via `src/lib/cn.ts` |
| `class-variance-authority` | Typed variant matrices for `src/components/ui/` primitives |
| `lucide-react` | Consistent `16px`/`18px`/`20px` stroke iconography across nav, actions, and status cues |
| `recharts` | Composable React charts for Reports (Month/Year) and Investments Asset Mix |
| `sonner` | Accessible toast notifications with action support (e.g., classification Undo) |

### 4.2 Single Headless Accessibility Layer
- Retain **`react-aria-components` (`v1.21.1`)** and `@internationalized/date` as the sole headless accessibility foundation for modals, popovers, menus, comboboxes, date/month pickers, tabs, tooltips, and form fields.
- **Do not install `@radix-ui/*` or Headless UI.** Mixing two headless accessibility stacks creates duplicate focus-trap, portal, and keyboard-navigation behavior.

### 4.3 Next.js 16 & Domain Invariants (Non-Negotiable)
Every PR in Track 1 must preserve all of the following repository contracts:

1. **Instant static shells (`next.config.ts`: `cacheComponents: true`, `partialPrefetching: true`).**
   - Every route under `src/app/(app)/` renders its outer `data-testid="*-shell"` synchronously outside `<Suspense>` and streams request-time workspace data into `data-testid="*-content"` inside `<Suspense>`.
   - Covered shells (`tests/instant/app-navigation.spec.ts`): `app-shell`, `home-shell` / `home-content`, `transactions-shell` / `transactions-import-content` / `transactions-review-content` / `transactions-all-content`, `reports-shell` / `reports-content`, `settings-shell` / `settings-content`, `recurring-shell` / `recurring-content`, `settlements-shell` / `settlements-content`, `investments-shell` / `investments-content`, and `more-shell`.
2. **Default `<Link>` prefetching (`docs/navigation-prefetch-audit.md`).**
   - Keep framework-managed `<Link href={...}>` defaults everywhere. Do not introduce `prefetch={false}`, `prefetch={true}`, `router.prefetch()`, or custom hover/focus prefetch wrappers.
3. **Review workspace layout & breakpoint invariants (`docs/review-workspace-spec.md`).**
   - Never lock `.app-shell` or `.page-shell` to `100dvh` and never change `.app-main-scroll` overflow in a way that clips Review or other pages.
   - Maintain `(max-width: 960px)` as the single source of truth for wide vs. stacked Review layout, subscribed via `useSyncExternalStore` + `matchMedia` (server snapshot `stacked = false`).
   - Preserve one-panel-one-save (`isBatching = selectedIds.length >= 2`), scrolling `.review-detail-body` with non-sticky sibling `.review-decision-actions` footer, keyboard shortcuts, and measured bottom-bar offset above `.app-mobile-nav` on stacked viewports.
4. **Financial correctness & household flexibility (`docs/focused-budgeting-experience-spec.md`).**
   - Keep all currency/rate calculations decimal-safe via `big.js` and preserve server-computed reporting/valuation figures without client-side floating-point re-aggregation.
   - Support 1, 2, or N active workspace members dynamically (no hardcoded two-person assumptions, no fixed member names, single-member workspaces never shown an incomplete-setup error, Settlements displays a calm explanatory empty state for 1-member workspaces).
   - Keep partial-month ("Based on reviewed transactions") and pending-FX (`describePendingFx`) disclosures prominent wherever totals are displayed.
   - Pass WCAG 2.1 AA automated checks (`tests/e2e/accessibility.spec.ts` — zero `serious` or `critical` `axe-core` violations).

---

## 5. Shared UI Component Library Specification (`src/components/ui/`)

### Governing Rule
Feature components under `src/components/<feature>/` and route pages under `src/app/` **must compose primitives from `src/components/ui/`** and semantic Tailwind utility tokens. Do not invent new global presentation utility classes in `src/app/globals.css`.

Existing utilities in `src/components/shared/` (`modal.tsx`, `confirmation-modal.tsx`, `currency-input.tsx`, `import-source-cell.tsx`) will either migrate into `src/components/ui/` (generic primitives) or remain domain-specific helpers (e.g. `import-source-cell.tsx`, `currency-input.tsx`) rebuilt on top of `src/components/ui/` inputs. `CategoryCombobox` and `CategorySelect` will converge onto one accessible category picker API backed by `react-aria-components`.

### Primitive Inventory

| Component | File (`src/components/ui/`) | Backing / Primitives | Contract & Key Variants |
| --- | --- | --- | --- |
| `Button` / `ButtonLink` | `button.tsx` | Native `<button>` / `next/link` + CVA | Variants: `primary`, `secondary`, `ghost`, `danger`, `soft`; Sizes: `sm`, `md`, `lg`, `icon`; loading spinner state, `active:scale-[0.98]` with reduced-motion guard. |
| `Card` | `card.tsx` | Semantic `<section>`/`<div>` | Composable `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter`; variants: `default` (white + hairline border), `subtle` (`--bg-subtle`), `interactive`. |
| `KpiCard` | `kpi-card.tsx` | Composes `Card` + `MoneyAmount` | Explicit visual tiers: `tier="primary"` (hero financial totals) vs `tier="secondary"` (supporting breakdowns/counts); optional delta pill, semantic tone, icon, subtitle, and clickable link/drilldown wrapper. |
| `MoneyAmount` | `money-amount.tsx` | `<span>` + formatting helpers | Enforces `tabular-nums lining-nums`; `tone`: `neutral` (default for routine expenses), `positive`, `negative`, `muted`, `auto`; supports signed display, compact currency styling, and `dir="ltr"` numeric isolation inside RTL/Hebrew contexts. |
| `Badge` | `badge.tsx` | `<span>` + CVA | Semantic tones: `neutral`, `brand`, `positive`, `warning`, `negative`; optional leading icon or status dot; `sm`/`md` sizes. |
| `StatusBanner` | `status-banner.tsx` | `<div role="status"\|"alert">` | Persistent inline trust callouts (`info`, `positive`, `warning`, `negative`) with Lucide icon, title/message, and optional right-aligned action link/button. |
| `PageHeader` | `page-header.tsx` | `<header>` | Unified top-of-page structure: optional eyebrow/breadcrumb, `<h1>` title, muted description, right-aligned controls/actions slot, and optional bottom workflow tabs slot. |
| `Tabs` | `tabs.tsx` | `react-aria-components` `Tabs` / link-tab variant | Replaces ad-hoc tab strips across Transactions, Investments, and Settings with one underline/pill tab primitive supporting both client state and route `<Link>` tabs. |
| `SegmentedControl` | `segmented-control.tsx` | Radio group / `<nav>` link-segmented | Single pill-track toggle for compact view/mode switches (`Month / Year`, `Payment date / Adjusted period`, scope filters). |
| `MonthStepper` | `month-stepper.tsx` | Composes `MonthPicker` + `lucide-react` | Unified instant month selector (`<` Previous, clickable Month label opening `MonthPicker` popover, `>` Next, optional "All months" toggle) replacing the 3 separate implementations including Home's `<form method="GET">`. |
| `Field`, `Input`, `Textarea`, `Select`, `Checkbox`, `Switch` | `field.tsx`, `input.tsx`, `select.tsx`, `checkbox.tsx` | `react-aria-components` / semantic labels | Consistent label, required indicator, helper text, error message (`aria-describedby`), focus ring, and `40px` comfortable touch height. |
| `DataTable` | `data-table.tsx` | Semantic `<table>` wrappers | Composable `DataTable`, `DataTableHeader`, `DataTableRow`, `DataTableHead`, `DataTableCell`; right-aligned numeric column utility, sticky header option, horizontal scroll container, and mobile card fallback hook. |
| `EmptyState` | `empty-state.tsx` | Composes `Card` / centered stack | Lucide icon in subtle badge, concise title, explanatory description, and primary/secondary CTA buttons. |
| `Skeleton` | `skeleton.tsx` | CSS pulse (`motion-safe`) | `Skeleton`, `SkeletonText`, `SkeletonKpiGrid`, `SkeletonTable`, `SkeletonChart` matching real route card dimensions to eliminate Suspense CLS. |
| `Dropzone` | `dropzone.tsx` | Accessible file input + drag/drop region | Unified CSV/XLSX upload surface shared by bank statement Import and Investment snapshot Update Sheet. |
| `Modal` / `Sheet` | `modal.tsx`, `sheet.tsx` | `react-aria-components` `ModalOverlay`, `Modal`, `Dialog` | Centered dialog (`sm`/`md`/`lg`) and slide-over `Sheet` (right drawer on desktop, bottom sheet on mobile) with focus trap, Escape dismiss, and non-sticky footer layout. |
| `ConfirmationModal` | `confirmation-modal.tsx` | Composes `Modal` + `Button` | Standardized destructive/confirm dialog (replaces `src/components/shared/confirmation-modal.tsx`). |
| `DropdownMenu` | `dropdown-menu.tsx` | `react-aria-components` `MenuTrigger`, `Popover`, `Menu`, `MenuItem` | Replaces ad-hoc popovers in Account control (`account-control.tsx`) and Report Download menu (`report-toolbar.tsx`). |
| `Tooltip` | `tooltip.tsx` | `react-aria-components` `TooltipTrigger`, `Tooltip` | Accessible hover/focus explanations for FX rate provenance, adjusted-period notes, and truncated metadata. |

---

## 6. Track 1 Stacked PR Breakdown

All Track 1 PRs stack cleanly off `master` so each slice is independently reviewable, buildable, and verifiable.

### PR 1 — Redesign Plan Document
- **Branch:** `cursor/ui-redesign-plan-19c3` (base: `master`)
- **Scope:** Author this authoritative plan at `docs/superpowers/plans/2026-12-04-ui-redesign.md`.
- **Deliverables:** Complete audit, design token specification, shared component inventory, Next.js 16 & Review invariants, 9-PR Track 1 plan, and Track 2 roadmap.
- **Exit Criteria:** Documentation accurately matches current repo paths, scripts, tests, and architectural invariants.

### PR 2 — Frontend & Design System Agent Standards (`AGENTS.md`)
- **Branch:** `cursor/ui-agent-rules-19c3` (base: `cursor/ui-redesign-plan-19c3`)
- **Scope:** Codify HomeBooks UI/UX, design system, `src/components/ui/` composition rules, Tailwind v4 token usage, `react-aria-components` single-library policy, tabular numeric formatting, and Next.js 16 instant-shell / prefetch / Review invariants directly in `AGENTS.md`.
- **Deliverables:** Updated `AGENTS.md` preserving the Next.js auto-generated `<!-- BEGIN:nextjs-agent-rules --> ... <!-- END:nextjs-agent-rules -->` block intact.
- **Exit Criteria:** Clear, non-contradictory rules enforceable across all subsequent PRs; Next.js block untouched.

### PR 3 — Phase 1: Foundation, Tailwind v4 & Design Tokens
- **Branch:** `cursor/ui-foundation-tokens-19c3` (base: `cursor/ui-agent-rules-19c3`)
- **Scope:** Install approved dependencies (`tailwindcss`, `@tailwindcss/postcss`, `clsx`, `tailwind-merge`, `class-variance-authority`, `lucide-react`, `recharts`, `sonner`), configure PostCSS for Tailwind v4, wire `Plus Jakarta Sans` + `Heebo` via `next/font/google` in `src/app/layout.tsx`, and define semantic design tokens alongside legacy CSS safely.
- **Deliverables:**
  - `postcss.config.mjs` configured with `@tailwindcss/postcss`.
  - `src/app/globals.css` updated with Tailwind v4 `@import "tailwindcss";`, `@theme inline` token bindings, and `:root` semantic variables while scoping/preserving legacy rules so zero existing screens regress before migration.
  - `src/lib/cn.ts` (`clsx` + `tailwind-merge` helper).
  - Global `<Toaster />` (`sonner`) mounted cleanly in `src/app/layout.tsx` (or app shell) with semantic token styling.
- **Exit Criteria:** `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run test:review` pass; no visual regressions on unmigrated pages; fonts and tokens active in DOM.

### PR 4 — Phase 2: Shared UI Component Library (`src/components/ui/`)
- **Branch:** `cursor/ui-shared-components-19c3` (base: `cursor/ui-foundation-tokens-19c3`)
- **Scope:** Implement the complete `src/components/ui/` primitive library specified in Section 5 using Tailwind v4 tokens, `class-variance-authority`, `react-aria-components`, and `lucide-react`.
- **Deliverables:** All primitives in `src/components/ui/` (`button.tsx`, `card.tsx`, `kpi-card.tsx`, `money-amount.tsx`, `badge.tsx`, `status-banner.tsx`, `page-header.tsx`, `tabs.tsx`, `segmented-control.tsx`, `month-stepper.tsx`, `field.tsx`, `input.tsx`, `select.tsx`, `checkbox.tsx`, `data-table.tsx`, `empty-state.tsx`, `skeleton.tsx`, `dropzone.tsx`, `modal.tsx`, `sheet.tsx`, `confirmation-modal.tsx`, `dropdown-menu.tsx`, `tooltip.tsx`) plus unified accessible category picker support and unit/component tests for `MoneyAmount` and key variants where helpful.
- **Exit Criteria:** `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run test:review` pass; every primitive strictly uses semantic design tokens (zero hardcoded hex/`rgba()`), supports keyboard navigation and `prefers-reduced-motion`.

### PR 5 — Phase 3: App Shell, Navigation & Auth Screens
- **Branch:** `cursor/ui-shell-and-auth-19c3` (base: `cursor/ui-shared-components-19c3`)
- **Scope:** Redesign the authenticated application shell (`src/app/(app)/layout.tsx`, `src/components/app-shell/*`, `src/app/(app)/more/page.tsx`, `src/app/(app)/loading.tsx`, `src/app/(app)/error.tsx`) and authentication/onboarding screens (`src/app/(auth)/*`, `src/components/auth/*`, `src/app/oauth/consent/page.tsx`).
- **Deliverables:**
  - Desktop sidebar (`app-shell-client.tsx`) with crisp hairline border, refined `BrandMark`, grouped navigation sections (`Overview` / `Manage`) with `lucide-react` icons, subtle active pill (`--accent-soft` / `--accent-text`), and attention badge for Review queue (`review-queue-badge.tsx`).
  - Mobile sticky header and fixed bottom tab bar with crisp icons + labels, `prefers-reduced-transparency` solid fallback, and preserved `.app-mobile-nav` measurement contract for Review.
  - Account control rebuilt on `DropdownMenu` (`account-control.tsx`); redesigned `/more` hub with clean icon-card rows.
  - Layout-matched `<Skeleton />` route fallbacks (`route-data-fallback.tsx`) and redesigned `AppErrorState`.
  - Clean centered card layout for Sign In, Sign Up, Onboarding, MFA, and OAuth Consent screens.
- **Exit Criteria:** All verification gates pass plus `tests/instant/app-navigation.spec.ts` (every shell/content contract preserved) and `tests/e2e/accessibility.spec.ts`; `.app-main-scroll` overflow invariant intact.

### PR 6 — Phase 4a: Home Screen Redesign
- **Branch:** `cursor/ui-home-redesign-19c3` (base: `cursor/ui-shell-and-auth-19c3`)
- **Scope:** Redesign `src/app/(app)/page.tsx` and supporting Home client components so a user immediately sees month trustworthiness, primary totals, spending-scope breakdown, top categories, and recent activity.
- **Deliverables:**
  - Replace the `<form method="GET">` + **Load month** button with an instant client-transition `MonthStepper` (matching URL `?month=YYYY-MM` while keeping instant static shell `home-shell` / `home-content`).
  - Prominent **Month Completeness** card using `<StatusBanner />` / `<Badge />` and a clear single primary next-action CTA (`nextAction.href`).
  - **Tiered KPI bento grid** separating Tier-1 primary financial figures (Income, Total Spending, Net Savings with savings-rate indicator) from Tier-2 spending-scope breakdown (dynamic per-member personal totals + Shared total) via `<KpiCard />` and `<MoneyAmount />`.
  - Visual **Spending Scope distribution bar** (using `--chart-*` tokens) and **Top Categories** ranked horizontal bars linking directly to Reports drilldown (`buildReportsHref`).
  - Clean **Recent Activity** feed with `dir="auto"` merchant text, subtle category/scope badges, and tabular right-aligned amounts.
- **Exit Criteria:** Verification gates pass, including `tests/instant/app-navigation.spec.ts` (`home-shell`/`home-content`), solo and multi-member workspace rendering, and partial-month / pending-FX warning visibility.

### PR 7 — Phase 4b: Reports Redesign & Interactive Charts
- **Branch:** `cursor/ui-reports-redesign-19c3` (base: `cursor/ui-home-redesign-19c3`)
- **Scope:** Redesign `src/app/(app)/reports/page.tsx`, `src/features/reporting/report-toolbar.tsx`, and `src/features/reporting/report-drilldown.tsx`, decomposing the 685-line page into clean modular view components and adding interactive `recharts` visualizations.
- **Deliverables:**
  - Unified `PageHeader` + `ReportToolbar` using `SegmentedControl` (`Month / Year`), `MonthStepper`, `DropdownMenu` (Download CSV/workbook), and tucked Advanced reporting mode toggle (`Payment date / Adjusted period`).
  - **Tiered KPIs** with calculated Savings Rate badge and inline `<StatusBanner />` for partial-month and `describePendingFx` notices.
  - **Month view charts (`recharts`):** Interactive Category Breakdown bar chart and Member/Shared Scope chart synchronized with `ReportDrilldown` (`kind`, `member`, `category` URL slice params) so clicking a bar/slice filters the included line-items panel.
  - **Year view charts (`recharts`):** 12-month Income vs. Expenses grouped bars with Net Savings line overlay + clickable month drill-through, paired with crisp tabular monthly comparison and monthly averages table.
  - Clean collapsible/distinct Advanced & FX valuation metadata section preserving all existing export links and drilldown test hooks.
- **Exit Criteria:** Verification gates pass plus `tests/e2e/report-drilldown.spec.ts`, `tests/e2e/report-export.spec.ts`, `tests/e2e/accessibility.spec.ts` (`/reports?view=year`), and `tests/instant/app-navigation.spec.ts` (`reports-shell`/`reports-content`).

### PR 8 — Phase 4c: Transactions Redesign & Client Decomposition
- **Branch:** `cursor/ui-transactions-redesign-19c3` (base: `cursor/ui-reports-redesign-19c3`)
- **Scope:** Redesign the entire Transactions hub—Import (`src/app/(app)/transactions/page.tsx`, `import-preview-client.tsx`), Review (`src/app/(app)/transactions/review/page.tsx`, `review-queue-client.tsx`), and History (`src/app/(app)/transactions/all/page.tsx`, `expenses-page-client.tsx`)—and decompose the three monolithic client files into focused subcomponents.
- **Deliverables:**
  - Shared `TransactionsPageFrame` / `TransactionsWorkflowNav` rebuilt on `PageHeader` + `Tabs` with consistent icons and live Review attention badge (`tests/e2e/transactions-header.spec.ts` compliant).
  - **Import (`/transactions`):** Decompose `import-preview-client.tsx` (896 lines) into `ImportDropzone`, `ImportPreviewSummary`, `ImportPreviewTable`, and `ImportHistoryList` using `Dropzone`, `DataTable`, `Badge`, and `StatusBanner`.
  - **Review (`/transactions/review`):** Decompose `review-queue-client.tsx` (2,603 lines) into focused modules (`ReviewToolbar`, `ReviewQueueTable`, `ReviewDetailPanel`, `ReviewBatchPanel`, `ReviewBatchDialog`, `ReviewMobileBatchBar`, `useReviewBreakpoint`) while **strictly preserving every `docs/review-workspace-spec.md` invariant**: single `(max-width: 960px)` breakpoint via `useSyncExternalStore`, one-panel-one-save (`>= 2` marked), scrolling `.review-detail-body` + sibling footer, keyboard shortcuts, and `sonner` toast with Undo action.
  - **History (`/transactions/all`):** Decompose `expenses-page-client.tsx` (1,784 lines) into `HistoryFilterBar` (using `MonthStepper` with "All months" toggle), `HistoryTable`, `ManualEntrySheet`, `ExpenseEditSheet`, and `AllocationEditor` / `RefundLink` built on `Sheet`/`Modal` and unified category picker.
- **Exit Criteria:** Verification gates pass plus `tests/e2e/review-workflow.spec.ts`, `tests/e2e/transactions-header.spec.ts`, `tests/e2e/transactions-navigation.spec.ts`, `tests/e2e/category-surfaces.spec.ts`, `tests/e2e/date-pickers.spec.ts`, `tests/e2e/accessibility.spec.ts`, and `tests/instant/app-navigation.spec.ts`.

### PR 9 — Phase 5: Secondary Surfaces & Legacy CSS Retirement
- **Branch:** `cursor/ui-secondary-and-cleanup-19c3` (base: `cursor/ui-transactions-redesign-19c3`)
- **Scope:** Align Investments, Recurring, Settlements, and Settings with the shared design system, decompose the remaining monolithic client files, and remove migrated legacy CSS rules from `src/app/globals.css`.
- **Deliverables:**
  - **Investments (`/investments`):** Align `investments-page-client.tsx`, `investment-overview.tsx`, `investment-account-tiles.tsx`, `investment-holdings-board.tsx`, and `investment-update-sheet.tsx` on `PageHeader`, `Tabs`, `KpiCard`, `DataTable`, `Sheet`, `Dropzone`, and replace raw CSS asset bars with an interactive `recharts` Asset Mix chart synced with holdings filters (`tests/e2e/investment-update-sheet.spec.ts` compliant).
  - **Recurring (`/recurring`):** Decompose `recurring-page-client.tsx` (1,570 lines) into `RecurringKpiStrip` (monthly annualized/active recurring totals), `RecurringTimelineList`, `RecurringRuleSheet`, and `RecurringVersionModal`.
  - **Settlements (`/settlements`):** Redesign `shared-settlements-page-client.tsx` with clear net balance hero cards, participant settlement actions, historical settlement ledger, and a calm `EmptyState` for 1-member workspaces.
  - **Settings (`/settings`):** Decompose `settings-page-client.tsx` (983 lines) into tabbed sections (`General & Currency`, `Categories`, `Household & Members`, `Connected Apps` / `oauth-grants-card.tsx`) using `Tabs`, `Card`, `DataTable`, and `ConfirmationModal`.
  - **Legacy CSS cleanup:** Audit and delete all dead/migrated rules from `src/app/globals.css`, reducing the file to Tailwind v4 imports, `@theme inline` tokens, `:root` semantic variables, font/base defaults, reduced-motion/transparency utilities, and any minimal unavoidable Review/DatePicker overrides.
- **Exit Criteria:** Full verification suite passes (`npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run test:review`, E2E accessibility, instant-navigation, investment-update-sheet, and review-workflow suites); zero orphaned legacy classes referenced in `src/`.

---

## 7. Track 2 Follow-Up Roadmap (UX & Information Architecture Refactor)

Track 2 begins **only after Track 1 (`PR 1`–`PR 9`) has landed** and the shared component library and design standards are stable in `master`. Each Track 2 initiative should receive its own focused design/implementation PR:

1. **Investments Snapshot & Recurring Completeness Cues on Home.**
   - Surface a compact net-portfolio summary card (total value, gain/loss, stale-account warning if >45d) and a recurring-entries status cue (pending/upcoming monthly generations) on Home alongside the monthly budgeting snapshot—without diluting the primary monthly budget loop.
2. **Unified Global `+ Add / Import` Entry Point.**
   - Provide one persistent quick-action trigger in the App Shell header/sidebar opening a clean action menu/sheet for: **Import bank/card statement**, **Update investment snapshot**, and **Add manual entry**, reducing cross-route hunting when new files arrive.
3. **Refined Navigation Grouping.**
   - Graduate **Investments** from its Beta secondary placement into a first-class wealth/portfolio group alongside budgeting.
   - Contextualize **Settlements** based on workspace shape (highlighted for 2+ active members; de-emphasized or tucked cleanly for solo workspaces while remaining directly accessible).
   - Tuck **Settings** cleanly into workspace/account chrome (sidebar footer & account menu) so primary navigation stays focused on financial workflows.
4. **Guided 3-Step Monthly Close Checklist on Home.**
   - Replace the single-line completeness card with a compact, collapsible 3-step Monthly Close progress indicator—**1. Import statements** → **2. Review & classify queue** → **3. Confirm recurring & review monthly report**—giving households unmistakable confidence when a month is closed.

---

## 8. Verification & Quality Gates

Every implementation PR (`PR 3` through `PR 9`) must pass these verification gates before merge:

### Required Automated Checks (Every Implementation PR)
```bash
npm run lint
npx tsc --noEmit
npm run build
npm run test:review
```

### Targeted Browser, Accessibility & Instant-Shell Suites (Run When Affected Surfaces Change)
- **WCAG 2.1 AA automated audit (zero `serious` or `critical` `axe-core` violations):**
  - `tests/e2e/accessibility.spec.ts` (covers `/transactions`, `/transactions/review`, `/transactions/all`, `/more`, `/recurring`, `/reports?view=year`; extend coverage to `/` and `/investments` as those surfaces land).
- **Next.js 16 instant static shell & client navigation contracts:**
  - `tests/instant/app-navigation.spec.ts` (`npm run test:instant` — validates every `*-shell` renders before `*-content` on initial load and client transitions).
- **Feature-specific E2E regression suites:**
  - PR 7 (Reports): `tests/e2e/report-drilldown.spec.ts`, `tests/e2e/report-export.spec.ts`
  - PR 8 (Transactions): `tests/e2e/review-workflow.spec.ts`, `tests/e2e/transactions-header.spec.ts`, `tests/e2e/transactions-navigation.spec.ts`, `tests/e2e/category-surfaces.spec.ts`, `tests/e2e/date-pickers.spec.ts`
  - PR 9 (Secondary surfaces): `tests/e2e/investment-update-sheet.spec.ts`

### Manual & Visual Acceptance Checklist (Per Surface PR)
- Desktop (`1280px+`), tablet/review-boundary (`960px` and `961px`, plus `1024px` sidebar collapse), and mobile (`390×844`) viewports verified with zero unintended horizontal overflow.
- Solo (1-member) and multi-member (2+ members) workspace states checked for dynamic column scaling and calm empty states.
- Hebrew / mixed-direction merchant strings render cleanly with `Heebo` fallback and isolated LTR numeric alignment.
- `prefers-reduced-motion: reduce` and `prefers-reduced-transparency: reduce` verified on animated transitions and fixed mobile bars.
