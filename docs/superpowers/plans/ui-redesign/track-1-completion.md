# Track 1 Completion Plan

Part of [HomeBooks UI/UX Redesign Plan](../2026-12-04-ui-redesign.md). Replaces the Phase 4c and Phase 5 slicing in [roadmap.md](./roadmap.md).

## Decision

Finish Track 1 of the redesign as stacked PRs on top of #188 (`cursor/ui-stack-hardening-19c3`), so every page composes `src/components/ui/` and the legacy CSS is deleted. Track 2 stays out of scope until Track 1 is on `master`.

**Why:** the shared components and tokens exist, but only the shell, auth screens, and Home use them. The app mixes two visual systems plus ~5,300 lines (98 KB) of legacy CSS in `src/app/legacy/*.css`.

**Simplicity review (2026-12-04):** the owner's decisions on the review are recorded on PR #189. In short: keep stacking and merge once at the end, keep the charts, split files only as far as the size hook forces, split Review into two PRs, retire legacy CSS per slice (no separate retirement slice), and make the seed script required.

## Slices

One PR per slice, built one at a time. Each branch is cut from the previous slice's branch, and each PR targets that branch. Slice 0 stacks on this plan's branch, `cursor/ui-track1-completion-plan`. The owner merges the whole stack (#180 through slice 7) together at the end; do not merge or rebase onto `master` in between.

| # | Slice | Branch | Base branch | Plan |
| --- | --- | --- | --- | --- |
| 0 | Verify #186–#188, move shell CSS, delete dead CSS, seed script | `cursor/ui-verify-shell-seed` | `cursor/ui-track1-completion-plan` | [00](./track-1/00-verify-shell-and-seed.md) |
| 1 | Reports (with charts) | `cursor/ui-reports` | `cursor/ui-verify-shell-seed` | [01](./track-1/01-reports.md) |
| 2 | Import + shared Transactions header | `cursor/ui-import` | `cursor/ui-reports` | [02](./track-1/02-import.md) |
| 3 | History + date pickers | `cursor/ui-history` | `cursor/ui-import` | [03](./track-1/03-history.md) |
| 4a | Review mechanical extract | `cursor/ui-review-extract` | `cursor/ui-history` | [04a](./track-1/04a-review-extract.md) |
| 4b | Review restyle + `CategoryPicker` | `cursor/ui-review-restyle` | `cursor/ui-review-extract` | [04b](./track-1/04b-review-restyle.md) |
| 5 | Investments (per-row bars + Asset Mix chart) | `cursor/ui-investments` | `cursor/ui-review-restyle` | [05](./track-1/05-investments.md) |
| 6 | Recurring | `cursor/ui-recurring` | `cursor/ui-investments` | [06](./track-1/06-recurring.md) |
| 7 | Settlements + Settings + final legacy removal | `cursor/ui-settlements-settings` | `cursor/ui-recurring` | [07](./track-1/07-settlements-settings-legacy.md) |

## Rules For Every Slice

- **Primitives only:** compose `src/components/ui/` (`PageHeader`, `Card`, `KpiCard`, `MoneyAmount`, `Badge`, `StatusBanner`, `DataTable`, `EmptyState`, `Skeleton*`, `Button`/`ButtonLink`, `Field`/`Input`/`Select`/`Checkbox`/`Switch`, `CategoryPicker`, `Modal`/`Sheet`/`ConfirmationModal`, `DropdownMenu`, `Tabs`/`LinkTabs`, `SegmentedControl`/`SegmentedLinkControl`, `MonthStepper`, `Tooltip`, `Dropzone`). If a slice needs a missing primitive, add it to `src/components/ui/` with a unit test in `tests/review/ui-primitives.test.ts`.
- **Split only as far as the hook forces:** `scripts/check-staged-token-limit.mjs` checks every staged file in full, so any file over 20,000 bytes that a slice touches must be split. Extract presentational sections (tables, sheets, cards) first. Move state into new hooks only if the orchestrator is still over the limit after that. Files under the limit are restyled in place. For a file over the limit, put the extract and the restyle in two commits in the same PR (Review is the exception: two PRs, 4a and 4b). The decomposition tables in each slice list candidates in extraction order; stop when the file is under 20,000 bytes (aim for 16,000).
- **Legacy CSS:** never add selectors. Each slice deletes the legacy rules it orphans in the same PR. Before deleting a rule, confirm no remaining use with `rg -n '<class>' src`. Slice 7 removes what is left.
- **Behavior:** no API, route, query-param, or `data-testid` changes unless the slice says so. Keep `*-shell` outside `<Suspense>` and `*-content` inside it. Keep partial-month, pending FX (`describePendingFx`), and stale (>45 days) notices visible.
- **Gates:** `npx eslint <changed files>`, `npx tsc --noEmit`, `npm run build`, `npm run test:review`, `npm run check:file-size`, and the Playwright specs listed in the slice. Run each through the [local toolchain](#local-toolchain).

### Done Means (applies to every slice, plus the slice's own list)

The builder ran `node scripts/seed-local-household.mjs` (added in slice 0), started the app locally, opened every changed route, and saw it working at 390×844, 960, 961, 1024, and 1280 px widths, with no unintended horizontal overflow. They checked a solo workspace and a 2-member workspace, Hebrew merchant text (`dir="auto"`, LTR numbers), and `prefers-reduced-motion: reduce`. The PR body lists each command run and its pass/skip/fail counts. A spec that skipped for missing data counts as not verified, and the PR body must say so.

## How Browser Checks Run

### Local Toolchain

- **No installs:** do not run `npm install` or `npm ci` on this laptop (owner rule). `node_modules` comes from `~/private/finApp/node_modules`, copied by the owner: Intel `darwin-x64` binaries that match `package-lock.json`. In a worktree, clone it with `cp -c -R ~/private/finApp/node_modules node_modules` (an APFS clone; a symlink breaks Turbopack).
- **Node under Rosetta:** `export PATH=/Users/izzyz/private/finApp-worktrees/.tools/node-x64/bin:$PATH`, then `arch -x86_64 npm run <script>` or `arch -x86_64 node node_modules/...`. Verified: `DATABASE_URL=<dummy> arch -x86_64 node node_modules/next/dist/bin/next build` builds all routes.
- **Local database:** Docker `postgres:17` on `127.0.0.1:54322` with the Supabase roles, then the repo's `prepareLocalDatabase` migrations (see Database below).

### Setup

- **E2E (`npm run test:e2e`, `playwright.config.ts`):** runs `tests/e2e/`, one worker, against `http://localhost:3101`. If `PLAYWRIGHT_BASE_URL` is unset, Playwright starts `npm run dev:local -- --port 3101` and reuses an already-running server outside CI. Locally it uses the installed Google Chrome (`channel: "chrome"`).
- **Instant shells (`npm run test:instant`):** `scripts/run-instant-nav.mjs` runs `npm run build` with `EXPOSE_TESTING_API=1 FINAPP_AUTH_MODE=dev FINAPP_IMPORT_STORAGE=local`, then runs `playwright.instant.config.ts`. That config starts `node scripts/dev-local.mjs --production --port 3103` (never reuses a server) and runs the `desktop-chromium` and `mobile-chromium` (Pixel 7) projects.
- **Database:** `scripts/dev-local.mjs` hardcodes `postgres://postgres:postgres@127.0.0.1:54322/postgres`. The `DATABASE_URL` in `.env.example` (port 5432) is not used. If 54322 is not reachable, the script runs `supabase start --exclude logflare,vector` (Supabase CLI, not installed here). It then applies migrations (`scripts/local-database.mjs`), creates the `homebooks_fx_local` login, and starts the FX worker next to Next. No `.env` file is needed: `scripts/check-build-env.mjs` only checks variables in hosted mode.
- **Auth and data:** `FINAPP_AUTH_MODE=dev` auto-creates a solo workspace ("Dev User", ILS) on first request, with no login. Feature specs read household data through the API, and several skip or fail on a fresh database (`review-workflow`, `report-*`, `transactions-navigation`). The slice 0 seed script fills that gap.
- **Plain Postgres instead of the Supabase CLI (verified 2026-12-04):** works once the Supabase roles exist:

```bash
docker run -d --rm --name homebooks-pg -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:54322:5432 postgres:17
docker exec homebooks-pg psql -U postgres -c "create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;"
arch -x86_64 npm run dev:local -- --port 3101   # applies migrations; or let Playwright start it
```

Without those three roles, the migrations fail with `role "anon" does not exist`. With them, the full migration ledger applied cleanly through `prepareLocalDatabase`.

### Status On `cursor/ui-track1-completion-plan`

No browser check has run yet, so #186–#188 are still not verified in a browser. The earlier blocker (`npm ci` could not reach the registry) is replaced by the local toolchain above. The PR #188 Vercel preview sits behind Vercel Authentication and uses hosted Supabase, so it is not a target for these checks.

### Commands Each Slice Runs

```bash
export PATH=/Users/izzyz/private/finApp-worktrees/.tools/node-x64/bin:$PATH
arch -x86_64 node scripts/seed-local-household.mjs                                        # port 3101 server running
arch -x86_64 node node_modules/.bin/playwright test tests/e2e/accessibility.spec.ts <slice specs>
arch -x86_64 npm run test:instant                                                         # port 3103
```

For viewport, Hebrew, and reduced-motion checks, open `http://localhost:3101` in Chrome DevTools device mode (or with the Playwright MCP). Stop the dev server and any Docker container you started before you finish.
