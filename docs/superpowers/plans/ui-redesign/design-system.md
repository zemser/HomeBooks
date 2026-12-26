# Design System, Approved Stack & Invariants

Part of [HomeBooks UI/UX Redesign Plan](../2026-12-04-ui-redesign.md).

## 1. Theme Direction & Semantic Color Tokens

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
| Caption ink | `--text-caption` | `#5F6D67` | Placeholders, timestamps, tertiary helper copy (≥ 4.5:1 on every surface token) |
| Brand primary | `--accent-primary` | `#1B5E4B` | Primary CTA fill, active nav indicator, focus ring base |
| Brand hover | `--accent-hover` | `#14493A` | Primary CTA hover/pressed state |
| Brand soft | `--accent-soft` | `#E6F4EF` | Active nav pill fill, selected chip background |
| Brand active text | `--accent-text` | `#0F3D30` | Text and icons rendered on `--accent-soft` |
| Brand on-primary | `--accent-on-primary` | `#FFFFFF` | Text and icons rendered on `--accent-primary` |

### Semantic Financial Tokens

All status and financial-delta tokens meet WCAG 2.1 AA contrast (`>= 4.5:1` for normal text, `>= 3:1` for large text and UI components) and **must always pair color with text, sign (`+`/`-`), or an icon—never color alone**.

| Financial Meaning | Text Token | Surface Token | Border Token | Rule |
| --- | --- | --- | --- | --- |
| Positive / Income / Gains / Complete | `--status-positive-text: #157A54` | `--status-positive-bg: #E8F6F0` | `--status-positive-border: #B7E4D0` | Positive savings, inflows, portfolio gains, complete month |
| Neutral Outflow / Routine Expense | `--text-primary: #0F1714` | `--bg-surface: #FFFFFF` | `--border-default: #E2E8E5` | Routine spending uses calm primary ink—never alarming red |
| Negative / Deficit / Loss / Destructive / Error | `--status-negative-text: #C23B3B` | `--status-negative-bg: #FDF2F2` | `--status-negative-border: #F5C6C6` | Negative savings, portfolio losses, validation errors, delete actions |
| Warning / In-Progress / Pending FX / Stale | `--status-warning-text: #9A6700` | `--status-warning-bg: #FEF6E2` | `--status-warning-border: #F4DC9E` | Partial-month review counts, pending FX conversion, stale holdings (>45d) |

### Categorical Chart Palette

Six harmonized, perceptually distinct tones for multi-member spending scopes, category breakdowns, and investment asset classes (ordered so solo and 2-member households get maximum contrast first):

| Token | Hex | Primary Use |
| --- | --- | --- |
| `--chart-1` | `#1B5E4B` | Emerald (Shared / Primary series / Equities) |
| `--chart-2` | `#3B6EA5` | Slate Blue (Member 1 / Income comparison / Bonds) |
| `--chart-3` | `#C98A2C` | Amber Ochre (Member 2 / Cash & Money Market) |
| `--chart-4` | `#C4634D` | Terracotta (Member 3 / Real Estate / Secondary category) |
| `--chart-5` | `#7C5A99` | Plum (Member 4 / Alternative / Additional category) |
| `--chart-6` | `#2A8C82` | Teal (Additional member / Other asset class) |

## 2. Light Mode First, Dark-Mode-Ready

- Track 1 ships a refined light theme (`color-scheme: light`) as the sole active palette.
- Every UI primitive and feature surface consumes semantic CSS custom properties exposed through Tailwind v4 `@theme inline` tokens (`bg-canvas`, `bg-surface`, `bg-subtle`, `border-default`, `text-primary`, `text-muted`, `bg-accent-primary`).
- No component under `src/components/ui/` may hardcode hex or `rgb()`/`rgba()` palette colors (enforced deterministically by `tests/review/engineering-guardrails.test.ts`). Legacy CSS variables inside `src/app/legacy/*.css` avoid collisions (e.g. `--legacy-accent-soft`) so unmigrated pages remain visually unaffected.

## 3. Typography & Numeric Formatting

- **Font pairing:** Load `Plus Jakarta Sans` and `Heebo` (weights `400`, `500`, `600`, `700`) via `next/font/google` in `src/app/layout.tsx`, attaching `--font-jakarta` and `--font-heebo` on `<html>`.
  - `--font-sans: var(--font-jakarta), var(--font-heebo), ui-sans-serif, system-ui, sans-serif;`
- **Strict tabular numerals:** All monetary values, percentages, exchange rates, counts, and dates use `font-variant-numeric: tabular-nums lining-nums`, enforced structurally via `<MoneyAmount />` and `@utility tabular-nums-lining`.
- **Type scale:**
  - Page title: `24px–28px` (`1.5rem–1.75rem`), `font-semibold`/`font-bold`, `tracking-[-0.025em]`, `leading-tight`.
  - Section heading: `16px–18px` (`1rem–1.125rem`), `font-semibold`, `tracking-[-0.015em]`.
  - Tier-1 KPI figure: `28px–32px` (`1.75rem–2rem`), `font-semibold`, `tracking-[-0.03em]`, `tabular-nums`.
  - Tier-2 KPI figure: `20px–22px` (`1.25rem–1.375rem`), `font-semibold`, `tabular-nums`.
  - Body / table cell: `14px` (`0.875rem`), `leading-5`.
  - Metadata / label / eyebrow: `12px–13px` (`0.75rem–0.8125rem`), `font-medium`, muted ink.

## 4. Data Visualization, Feedback & Motion

- **Interactive charts (`recharts`):**
  - Reports Month view: Category spending horizontal bar chart and Spending Scope chart synced with `ReportDrilldown` URL slice filters (`kind`, `member`, `category`).
  - Reports Year view: 12-month Income vs. Expenses grouped bar chart with Savings trend line overlay + clickable month selection.
  - Investments Overview: Interactive Asset Mix breakdown synced with holdings table asset-class filters.
  - Charts render inside responsive containers with explicit heights (zero CLS), formatted tooltips, and accessible text/table alternatives.
- **Loading skeletons:** Replace generic spinners/blank fallbacks in `RouteDataFallback` with layout-matched `<Skeleton />` compositions.
- **Notifications & trust cues:** Use `sonner` (`<Toaster />`) exclusively for transient feedback (saved classification + Undo, copied link, export started). Use inline `<StatusBanner />` for persistent financial-trust states (partial-month counts, `describePendingFx`, stale snapshots >45d, 1-member settlement guidance).
- **Motion & transparency:** Micro-transitions (`150ms–180ms`, `cubic-bezier(0.23, 1, 0.32, 1)`), with `@media (prefers-reduced-motion: reduce)` and `@media (prefers-reduced-transparency: reduce)` overrides.

## 5. Approved Tech Stack & Non-Negotiable Invariants

### Approved Library Additions (Exact-Pinned via `--save-exact`)

| Package | Purpose |
| --- | --- |
| `tailwindcss` (v4), `@tailwindcss/postcss` | Utility-first styling + `@theme` CSS token integration |
| `clsx`, `tailwind-merge` | Deterministic class composition via `src/lib/cn.ts` |
| `class-variance-authority` | Typed variant matrices for `src/components/ui/` primitives |
| `lucide-react` | Consistent `16px`/`18px`/`20px` stroke iconography |
| `recharts` | Composable React charts for Reports and Investments |
| `sonner` | Accessible transient toast notifications with Undo actions |

- **Single headless accessibility layer:** Retain `react-aria-components` and `@internationalized/date`. Never install `@radix-ui/*` or `@headlessui/*` (enforced by `tests/review/engineering-guardrails.test.ts`).

### Repository Contracts

1. **Instant static shells (`cacheComponents: true`, `partialPrefetching: true`):** Every route under `src/app/(app)/` renders `data-testid="*-shell"` synchronously outside `<Suspense>` and streams request-time data into `data-testid="*-content"` inside `<Suspense>` (`tests/instant/app-navigation.spec.ts`).
2. **Default `<Link>` prefetching:** Keep framework defaults everywhere (enforced by `tests/review/prefetching.test.ts`).
3. **Review workspace invariants (`docs/review-workspace-spec.md`):** Never lock `.app-shell` or `.page-shell` to `100dvh`; keep `(max-width: 960px)` via `useSyncExternalStore` + `matchMedia` (server snapshot `stacked = false`); preserve one-panel-one-save (`isBatching = selectedIds.length >= 2`), scrolling `.review-detail-body` with non-sticky `.review-decision-actions` footer, keyboard shortcuts, and `.app-mobile-nav` clearance.
4. **Financial correctness & household flexibility:** Decimal-safe `big.js` math, dynamic 1..N active members, prominent partial-month and `describePendingFx` disclosures, WCAG 2.1 AA (`tests/e2e/accessibility.spec.ts`).
