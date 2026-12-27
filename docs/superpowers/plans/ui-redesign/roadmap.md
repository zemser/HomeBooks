# Track 1 Stacked PR Roadmap & Track 2 Follow-Up

Part of [HomeBooks UI/UX Redesign Plan](../2026-12-04-ui-redesign.md).

## Track 1 Stacked PR Breakdown

All Track 1 PRs form one stack based on `master` (the remaining slices stack on #188; see [track-1-completion.md](./track-1-completion.md)) so each slice is independently reviewable, buildable, verifiable, and compliant with the 5,000-token staged-file pre-commit hook.

### Foundation Guardrails & Plan Slices

- **Pre-commit Context Guard (PR #180):** `.githooks/pre-commit` + `scripts/check-staged-token-limit.mjs` preventing staged agent-authored files over 5,000 tokens (`bytes / 4`), with explicit split instructions.
- **Lean Agent Rules & Deterministic Guardrails (PR #181):** Keeps `AGENTS.md` `<= 600` tokens (preserving the Next.js block), places UI/Next.js/Review guidance in glob-scoped `.cursor/rules/*.mdc` (`alwaysApply: false`), and enforces exact dependency pinning, banned `@radix-ui/*`/`@headlessui/*`, and no raw hex/`rgba()` in `src/components/ui/` via `tests/review/engineering-guardrails.test.ts`.
- **Modular Redesign Plan (this PR):** Splits the UI redesign blueprint into an index (`docs/superpowers/plans/2026-12-04-ui-redesign.md`) and focused sub-documents under `docs/superpowers/plans/ui-redesign/` so every doc stays well under 5,000 tokens.

### Phase 1 — Foundation, Tailwind CSS v4 & Design Tokens
- **Scope:** Install exact-pinned approved UI packages (`tailwindcss`, `@tailwindcss/postcss`, `clsx`, `tailwind-merge`, `class-variance-authority`, `lucide-react`, `recharts`, `sonner`), configure `postcss.config.mjs`, wire `Plus Jakarta Sans` + `Heebo` via `next/font/google` in `src/app/layout.tsx`, define semantic tokens in `src/app/globals.css`, and isolate legacy styles into ordered, context-sized partials under `src/app/legacy/*.css` inside `@layer legacy` (renaming legacy `--accent-soft` to `--legacy-accent-soft` to prevent cascade collisions).
- **Deliverables:** `postcss.config.mjs`, `src/app/globals.css`, `src/app/legacy/*.css`, `src/lib/cn.ts`, `src/components/ui/toaster.tsx`, updated `src/app/layout.tsx` and exact-pinned `package.json`/`package-lock.json`.
- **Exit Criteria:** `npx eslint` on touched files, `npx tsc --noEmit`, `npm run build`, `npm run test:review` (including all guardrails), and `npm run check:file-size` pass with zero regressions on unmigrated pages.

### Phase 2 — Shared UI Component Library (`src/components/ui/`)
- **Scope:** Implement the `src/components/ui/` primitives specified in [component-library.md](./component-library.md) using Tailwind v4 semantic tokens, CVA, `react-aria-components`, and `lucide-react`, plus unified accessible category picker support and unit tests for `MoneyAmount` and key variants.
- **Exit Criteria:** Verification gates pass; every primitive obeys `GUARD-004` (zero hardcoded hex/`rgba()`), keyboard navigation, and `prefers-reduced-motion`.

### Phase 3 — App Shell, Navigation & Auth Screens
- **Scope:** Redesign `src/app/(app)/layout.tsx`, `src/components/app-shell/*`, `src/app/(app)/more/page.tsx`, `src/app/(app)/loading.tsx`, `src/app/(app)/error.tsx`, and auth/onboarding/OAuth screens (`src/app/(auth)/*`, `src/components/auth/*`, `src/app/oauth/consent/page.tsx`).
- **Deliverables:** Hairline desktop sidebar with grouped `Overview` / `Manage` navigation and Lucide icons, active pill (`--accent-soft`/`--accent-text`), Review attention badge, translucent mobile header/bottom nav with `prefers-reduced-transparency` fallback and preserved `.app-mobile-nav` measurement contract, `DropdownMenu`-backed `account-control.tsx`, layout-matched `<Skeleton />` fallbacks, and clean auth cards.
- **Exit Criteria:** Verification gates + `tests/instant/app-navigation.spec.ts` + `tests/e2e/accessibility.spec.ts`; `.app-main-scroll` overflow invariant intact.

### Phase 4a — Home Screen Redesign
- **Scope:** Redesign `src/app/(app)/page.tsx` and supporting Home components.
- **Deliverables:** Instant client-transition `MonthStepper` replacing `<form method="GET">`, prominent Month Completeness `<StatusBanner />` + single primary CTA, tiered KPI bento grid (`<KpiCard />` + `<MoneyAmount />`), Spending Scope distribution bar (`--chart-*`), Top Categories links into Reports drilldown, and clean Recent Activity feed.
- **Exit Criteria:** Verification gates + `tests/instant/app-navigation.spec.ts` (`home-shell`/`home-content`), solo/multi-member checks, partial-month and pending-FX visibility.

### Phase 4b — Reports Redesign & Interactive Charts
- **Slicing:** [Slice 1 of the Track 1 Completion Plan](./track-1/01-reports.md), after [slice 0: verification of #186–#188, shell CSS move, and seed script](./track-1/00-verify-shell-and-seed.md).
- **Scope:** Redesign and decompose `src/app/(app)/reports/page.tsx` (685 lines), `src/features/reporting/report-toolbar.tsx`, and `src/features/reporting/report-drilldown.tsx`.
- **Deliverables:** Unified `PageHeader` + `ReportToolbar` (`SegmentedControl`, `MonthStepper`, `DropdownMenu`), tiered KPIs with Savings Rate badge and inline trust banners, interactive `recharts` Month (category + scope synced with `ReportDrilldown`) and Year (12-month grouped bars + savings trend line) charts, and collapsible Advanced/FX metadata.
- **Exit Criteria:** Verification gates + `report-drilldown.spec.ts`, `report-export.spec.ts`, `accessibility.spec.ts`, and `app-navigation.spec.ts`.

### Phase 4c — Transactions Redesign & Client Decomposition
- **Slicing:** Built as four stacked PRs — [Import](./track-1/02-import.md), [History](./track-1/03-history.md), [Review extract](./track-1/04a-review-extract.md), [Review restyle](./track-1/04b-review-restyle.md) — per the [Track 1 Completion Plan](./track-1-completion.md). Files are split only as far as the 20,000-byte hook forces.
- **Scope:** Redesign and decompose Import (`import-preview-client.tsx`, 896 lines), Review (`review-queue-client.tsx`, 2,603 lines), and History (`expenses-page-client.tsx`, 1,784 lines — also resolving its pre-existing `react-hooks/refs` lint errors) so every module stays well under 5,000 tokens.
- **Deliverables:** Shared `PageHeader` + `Tabs` workflow nav; decomposed Import, Review (`ReviewToolbar`, `ReviewQueueTable`, `ReviewDetailPanel`, `ReviewBatchPanel`, `ReviewBatchDialog`, `ReviewMobileBatchBar`, `useReviewBreakpoint`), and History (`HistoryFilterBar`, `HistoryTable`, `ManualEntrySheet`, `ExpenseEditSheet`, `AllocationEditor`/`RefundLink`) strictly preserving every `docs/review-workspace-spec.md` invariant plus `sonner` Undo toasts.
- **Exit Criteria:** Verification gates + `review-workflow.spec.ts`, `transactions-header.spec.ts`, `transactions-navigation.spec.ts`, `category-surfaces.spec.ts`, `date-pickers.spec.ts`, `accessibility.spec.ts`, and `app-navigation.spec.ts`.

### Phase 5 — Secondary Surfaces & Legacy CSS Retirement
- **Slicing:** Built as three stacked PRs — [Investments](./track-1/05-investments.md), [Recurring](./track-1/06-recurring.md), [Settlements + Settings + final legacy removal](./track-1/07-settlements-settings-legacy.md) — per the [Track 1 Completion Plan](./track-1-completion.md). Legacy CSS is retired per slice (shell rules and dead selectors in slice 0); there is no separate retirement slice.
- **Scope:** Align Investments, Recurring (`recurring-page-client.tsx`, 1,570 lines), Settlements, and Settings (`settings-page-client.tsx`, 983 lines — also resolving its pre-existing `window.location.assign` lint warning) with `src/components/ui/`, replace the CSS stacked asset-mix bar with an interactive `recharts` Asset Mix chart (keeping the per-row `ShareBar`s, restyled on tokens), and delete all migrated `src/app/legacy/*.css` partials.
- **Exit Criteria:** Full `npm run lint` (0 errors/warnings repo-wide), `npx tsc --noEmit`, `npm run build`, `npm run test:review`, accessibility, instant-navigation, investment-update-sheet, and review-workflow E2E suites pass; zero orphaned legacy classes in `src/`.

---

## Track 2 Follow-Up Roadmap (UX & Information Architecture Refactor)

Begins **only after Track 1 lands** in `master`. Sliced and reordered in the [Track 2 Plan](./track-2-plan.md):

1. **Investments Snapshot & Recurring Completeness Cues on Home:** Compact net-portfolio summary card (total value, gain/loss, >45d stale warning) and recurring status cue without diluting the monthly budget loop.
2. **Unified Global `+ Add / Import` Entry Point:** Persistent quick-action menu/sheet in App Shell for bank statement import, investment snapshot update, and manual entry.
3. **Refined Navigation Grouping:** Graduate Investments into a primary wealth group, contextualize Settlements for 2+ vs. solo workspaces, and tuck Settings into workspace/account chrome.
4. **Guided 3-Step Monthly Close Checklist on Home:** Collapsible 3-step indicator (**1. Import statements** → **2. Review & classify queue** → **3. Confirm recurring & review monthly report**).
