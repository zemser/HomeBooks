# Slice 0 — Browser Verification Of #186–#188

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-browser-verification`
- **Base branch:** `cursor/ui-track1-completion-plan`

## Goal

Run the browser checks that #186 (shell and auth), #187 (Home), and #188 (hardening) never reported, and fix what fails. No new redesign work goes in this slice.

## Prerequisites

1. `npm ci` must succeed. On 2026-12-04 it failed because `registry.npmjs.org` was unreachable (see [How Browser Checks Run](../track-1-completion.md#how-browser-checks-run)). Run it from a network that reaches the public registry.
2. A local database on `127.0.0.1:54322`: the Supabase CLI (`supabase start`), or the plain Postgres fallback with the `anon`/`authenticated`/`service_role` roles.
3. Household data. Import at least two statements so the Review queue has rows, including two rows with the same merchant and one Hebrew merchant. Add a second member in Settings for the multi-member pass.

**Recommended (owner to confirm):** add `scripts/seed-local-household.mjs`. It would load committed synthetic statements through the existing import services: two members, a Hebrew merchant, a pending-FX row, and an investment snapshot older than 45 days. With it, every later slice runs the feature specs with zero data-dependent skips.

## Files Likely To Change (Fixes Only)

- `src/components/app-shell/*` (`app-shell-client.tsx`, `account-control.tsx`, `review-queue-badge.tsx`, `route-data-fallback.tsx`, `app-error-state.tsx`)
- `src/app/(app)/page.tsx`, `src/app/(app)/loading.tsx`, `src/app/(app)/more/page.tsx`, `src/components/home/*`
- `src/app/(auth)/*`, `src/components/auth/*`, `src/app/oauth/consent/page.tsx`
- `src/components/ui/*` when a primitive itself causes the failure (add a regression test in `tests/review/ui-primitives.test.ts`)

## Checks

| Check | Command or method |
| --- | --- |
| Accessibility, 8 routes + mobile `/` | `npx playwright test tests/e2e/accessibility.spec.ts` |
| Instant shells, 9 routes × desktop + Pixel 7 | `npm run test:instant` |
| Review layout still holds after the shell change | `npx playwright test tests/e2e/review-workflow.spec.ts tests/e2e/transactions-header.spec.ts` |
| Viewports 390×844, 960, 961, 1024, 1280 | Chrome device mode on `/`, `/more`, `/sign-in`, `/sign-up`, `/onboarding`, `/transactions/review` |
| Solo vs 2-member | Home scope breakdown and KPI grid in both states |
| Hebrew text | Home Recent Activity with a Hebrew merchant: `dir="auto"`, LTR amounts |
| Reduced motion and transparency | DevTools rendering emulation: mobile header and bottom nav use opaque `--bg-surface` with no `backdrop-filter`; no transforms |

## Invariants

- `.app-shell` computed overflow stays `visible`, and `.app-main-scroll` computed `overflow-x` stays `hidden`.
- `.app-mobile-nav` stays measurable for Review's stacked bottom clearance (`docs/review-workspace-spec.md`).
- The sidebar collapses at 1024 px; at 961–1024 px the mobile header and tab bar show while Review keeps two columns.

## Done Means

- `accessibility.spec.ts`: all 9 tests pass, 0 skipped.
- `npm run test:instant`: every test passes in both projects.
- `review-workflow.spec.ts` and `transactions-header.spec.ts` pass with no data-dependent skips (or each skip is listed as unverified).
- The PR body has a table of each failure found, its root cause, and its fix, plus screenshots of `/` at 390×844 and 1280 px. The builder ran each check and saw it pass.
