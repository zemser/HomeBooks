# Slice 0 — Verify #186–#188, Move Shell CSS, Delete Dead CSS, Seed Script

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-verify-shell-seed`
- **Base branch:** `cursor/ui-track1-completion-plan`

## Goal

Four commits, in this order:

1. **Seed script** (required), so every check below and in later slices runs with data.
2. **Browser verification** of #186 (shell and auth), #187 (Home), and #188 (hardening), with fixes for what fails.
3. **Shell CSS move** out of the legacy partials, checked where the shell and Review board lock are already being checked.
4. **Dead legacy CSS deletion.**

No new redesign work goes in this slice. Use the [local toolchain](../track-1-completion.md#local-toolchain); do not run `npm install` or `npm ci`.

## 1. Seed Script — `scripts/seed-local-household.mjs`

Drive the real HTTP routes of a running `npm run dev:local` server (`--base-url`, default `http://localhost:3101`). Dev auth needs no login. Do not call services directly.

- **Fixtures:** commit synthetic CSVs under `tests/fixtures/seed/` (no real bank data). Together they must produce: rows for two members, a Hebrew merchant, two queued rows with the same merchant (needed by `review-workflow.spec.ts`), a foreign-currency row that stays pending FX, and an investment snapshot dated more than 45 days ago.
- **Statements:** `POST /api/imports/preview`, then `POST /api/imports` per CSV, with `accountOwnerMemberId` set per member (or `joint`).
- **Investment snapshot:** `POST /api/investments/preview`, then `POST /api/investments` (the investment import routes; `/api/imports` does not take snapshots).
- **Second member:** dev auth has one user, `/api/workspace-members` has only `GET` and `PATCH`, and an invite needs a second signed-in user. Pick one path and record it in the PR body: a narrow SQL insert of the second `workspace_members` row against the local database only, or a second dev identity if one exists by then. Never add a production route for this.
- **Idempotent:** a second run must change nothing. Rely on the duplicate-statement block (the import responds with a duplicate outcome); treat that outcome as success. Make the member and snapshot steps check-then-create.
- Add a `seed:local` script to `package.json`.

**Built (2026-12-05):**

- **Second member: local SQL insert.** No second dev identity exists, so the script inserts one `users` row (`partner@homebooks.local`, "Noa (seed)") and one `workspace_members` row (`role = 'member'`) in a single transaction, with `on conflict do nothing` after a `GET /api/workspace-members` check. It refuses any `--database-url` or `--base-url` whose host is not `localhost`/`127.0.0.1`/`::1`. No route was added.
- **Server must use the local database:** before any write the script reads the owner from `GET /api/workspace-members` and requires that member id in the local database; otherwise it aborts. `--database-url` values with query parameters are rejected because `?host=` overrides the checked hostname.
- **Investment snapshot:** posted with a constant account label; a `409 duplicate` from `POST /api/investments` is the idempotency check.
- **Fixture dates:** the CSVs are templates anchored to the last full calendar month before the run date (`{{prev:DD}}`, `{{anchor:DD}}`, `{{next:DD}}`, `{{stale:DD}}`, `{{label}}`). Re-running in the same month renders identical files, so every import reports a duplicate; re-running in a later month imports a new set next to the old one.
- **Classified rows:** the partner and joint rows are classified through `POST /api/transaction-classifications` (only rows still in their statement's queue, so a rerun classifies nothing). The owner card's 23 rows stay queued for the Review specs (enough to scroll the board at 1280×900).
- **Pending FX:** the foreign row is in `THB`, which is outside the BOI/Frankfurter key list in `rate-keys.ts`, so the FX worker never values it.
- **Hebrew text on Home:** Recent Activity lists statement filenames, not merchants, so the joint statement is uploaded as `כרטיס-משותף-<anchor month>-<year>.csv`. Hebrew merchants (`שופרסל דיל`, `רמי לוי שיווק השקמה`) show on the Review board and History.

## 2. Browser Verification

| Check | Command or method |
| --- | --- |
| Accessibility, 8 routes + mobile `/` | `playwright test tests/e2e/accessibility.spec.ts` |
| Instant shells, 9 routes × desktop + Pixel 7 | `npm run test:instant` |
| Review layout still holds after the shell change | `playwright test tests/e2e/review-workflow.spec.ts tests/e2e/transactions-header.spec.ts` |
| Viewports 390×844, 960, 961, 1024, 1280 | Chrome device mode on `/`, `/more`, `/sign-in`, `/sign-up`, `/onboarding`, `/transactions/review` |
| Solo vs 2-member | Home scope breakdown and KPI grid in both states |
| Hebrew text | Home Recent Activity with the seeded Hebrew merchant: `dir="auto"`, LTR amounts |
| Reduced motion and transparency | DevTools rendering emulation: mobile header and bottom nav use opaque `--bg-surface` with no `backdrop-filter`; no transforms |

Fixes are limited to `src/components/app-shell/*`, `src/app/(app)/{page,loading}.tsx`, `src/app/(app)/more/page.tsx`, `src/components/home/*`, `src/app/(auth)/*`, `src/components/auth/*`, `src/app/oauth/consent/page.tsx`, and `src/components/ui/*` when a primitive causes the failure (add a regression test in `tests/review/ui-primitives.test.ts`).

## 3. Shell CSS Move

The base shell rules live in `src/app/legacy/01-base-and-shell.css`: `.page-shell` (:87, `.tool-shell` variant :93), `.app-shell` (:102), `.app-main-scroll` (:553), and `.app-mobile-nav` (:560). Their overrides live in `06-errors-reports-and-responsive.css` (responsive: :258, :262, :599, :609, :615, :707, :726, :738) and `07-pickers-and-investments.css` :1–8 (reduced transparency for `.app-mobile-header`, `.app-mobile-nav`, `.app-account-menu`).

- Move them into `src/app/globals.css` under `@layer base`, which sits below `legacy`, so the remaining legacy overrides (for example `.page-shell.transactions-shell` in `04`) still win. Moving a rule into Tailwind utilities instead puts it above `legacy` and can flip those overrides; only do that where no legacy rule overrides it.
- Keep the class names as hooks: the Review board lock and `review-workflow.spec.ts` measure them.
- Rerun section 2's checks after the move and compare computed styles before and after.

## 4. Dead Legacy CSS

A rough token scan finds about 127 of 538 class selectors in the partials with no match in `src/` (41/67 in `01`, 37/95 in `06`, 22/81 in `02`); #186 and #187 never deleted what they orphaned. For each selector, run `rg -n '<class>' src` (include dynamic `className` builders and `classList` / `querySelector` strings). Delete only selectors with no match, and list them in the PR body.

## Invariants

- `.app-shell` computed overflow stays `visible`, and `.app-main-scroll` computed `overflow-x` stays `hidden`. Never lock `.app-shell` or `.page-shell` to `100dvh`.
- `.app-mobile-nav` stays measurable for Review's stacked bottom clearance (`docs/review-workspace-spec.md`).
- The sidebar collapses at 1024 px; at 961–1024 px the mobile header and tab bar show while Review keeps two columns.

## Done Means

- `seed-local-household.mjs` runs twice on a fresh database; the second run reports duplicates and changes nothing.
- `accessibility.spec.ts`: all 9 tests pass, 0 skipped. `npm run test:instant`: every test passes in both projects.
- `review-workflow.spec.ts` and `transactions-header.spec.ts` pass with 0 data-dependent skips.
- `rg -n '^\.(page-shell|app-shell|app-main-scroll|app-mobile-nav)' src/app/legacy` prints only the compound overrides that other slices own (for example `.page-shell.transactions-shell`).
- The PR body has a table of each failure found, its root cause, and its fix, the list of deleted dead selectors, and screenshots of `/` and `/transactions/review` at 390×844, 961, and 1280 px before and after the CSS move. The builder ran each check and saw it pass.

## Result (2026-12-05)

These e2e failures also fail on `9e4eeb7` (before #180) against the same seed, so they predate the redesign stack and stay open for the slices that own Review, date pickers, and Reports:

- `review-workflow`: "filters survive reload" and `transactions-navigation` "Clear all filters" look for a "Clear all filters" button; the queue now says "Clear filters".
- `review-workflow`: "keyboard shortcuts" and "Save and next" click the visually hidden "This transaction" heading, and the merchant copy button intercepts the click.
- `review-workflow`: "review board short window" (1280×520) expects page scroll, but the board stays locked.
- `transactions-header`: "switching tabs" moves the header 20–30 px on the Review tab (tool-shell width).
- `date-pickers`: May 2026 never takes focus in the month dialog.
- `report-drilldown`: "slices filter instantly" keeps "All items" after a slice click.
- `investment-update-sheet`: "expanding positions" looks for `getByRole("columnheader", { name: "Share" })`, but the upload sheet's positions table uses `<th>` without `scope`, and Playwright 1.54.1 treats a bare `<th>` as a `cell`. It fails the same way on `9e4eeb7`, with the pre-redesign shell and CSS. Smallest fix: add `scope="col"` to the three `<th>` in `investment-update-sheet.tsx` (the reporting tables already do).

Under Rosetta, axe and client navigations in Chrome launched from x86-64 Node exceed the spec timeouts. Run the Playwright runner with a native arm64 Node against the x86-64 server when the toolchain is mixed.

Fixed while simplifying the shell CSS: Tailwind v4 compiles `max-[1024px]:` to `width < 1024px`, but the shell's mobile header and tab bar show through exactly 1024 px (`min-[1025px]:hidden`). At a viewport of exactly 1024 px the mobile utilities did not apply, so `.app-shell` stayed a grid and its legacy column template squeezed the page into a 280 px column. The shell utilities in `app-shell-client.tsx` and `account-control.tsx` now use `not-min-[1025px]:`, the exact complement of `min-[1025px]` (`@media not (min-width: 1025px)`), and the two compensating base rules (`.app-shell { grid-template-columns }` and the 1024 px `.app-main-scroll { padding-bottom: 8rem }`) are deleted. At 1024 px the shell now has the same mobile layout as 960 and 1023 px.
