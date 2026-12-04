# Track 1 Completion Plan

Part of [HomeBooks UI/UX Redesign Plan](../2026-12-04-ui-redesign.md). Replaces the Phase 4c and Phase 5 slicing in [roadmap.md](./roadmap.md).

## Decision

Finish Track 1 of the redesign as stacked PRs on top of #188 (`cursor/ui-stack-hardening-19c3`), so every page composes `src/components/ui/` and the legacy CSS can be deleted. Track 2 stays out of scope until Track 1 is on `master`.

**Why:** the shared components and tokens exist, but only the shell, auth screens, and Home use them. The app mixes two visual systems plus ~5,300 lines (98 KB) of legacy CSS in `src/app/legacy/*.css`.

## Slices

One PR per slice, built one at a time. Each branch is cut from the previous slice's branch, and each PR targets that branch. Slice 0 stacks on this plan's branch, `cursor/ui-track1-completion-plan`.

| # | Slice | Branch | Base branch | Plan |
| --- | --- | --- | --- | --- |
| 0 | Browser verification of #186–#188 | `cursor/ui-browser-verification` | `cursor/ui-track1-completion-plan` | [00](./track-1/00-browser-verification.md) |
| 1 | Phase 4b Reports | `cursor/ui-reports` | `cursor/ui-browser-verification` | [01](./track-1/01-reports.md) |
| 2 | Phase 4c Import | `cursor/ui-import` | `cursor/ui-reports` | [02](./track-1/02-import.md) |
| 3 | Phase 4c History | `cursor/ui-history` | `cursor/ui-import` | [03](./track-1/03-history.md) |
| 4 | Phase 4c Review | `cursor/ui-review` | `cursor/ui-history` | [04](./track-1/04-review.md) |
| 5 | Phase 5 Investments | `cursor/ui-investments` | `cursor/ui-review` | [05](./track-1/05-investments.md) |
| 6 | Phase 5 Recurring | `cursor/ui-recurring` | `cursor/ui-investments` | [06](./track-1/06-recurring.md) |
| 7 | Phase 5 Settlements + Settings | `cursor/ui-settlements-settings` | `cursor/ui-recurring` | [07](./track-1/07-settlements-settings.md) |
| 8 | Legacy CSS retirement | `cursor/ui-legacy-css-retirement` | `cursor/ui-settlements-settings` | [08](./track-1/08-legacy-css-retirement.md) |

## Rules For Every Slice

- **Primitives only:** compose `src/components/ui/` (`PageHeader`, `Card`, `KpiCard`, `MoneyAmount`, `Badge`, `StatusBanner`, `DataTable`, `EmptyState`, `Skeleton*`, `Button`/`ButtonLink`, `Field`/`Input`/`Select`/`Checkbox`/`Switch`, `CategoryPicker`, `Modal`/`Sheet`/`ConfirmationModal`, `DropdownMenu`, `Tabs`/`LinkTabs`, `SegmentedControl`/`SegmentedLinkControl`, `MonthStepper`, `Tooltip`, `Dropzone`). If a slice needs a missing primitive, add it to `src/components/ui/` with a unit test in `tests/review/ui-primitives.test.ts`.
- **File size:** every new or changed file stays well under 5,000 tokens (target `< 16,000` bytes, hard limit 20,000 bytes). Run `npm run check:file-size` before each commit.
- **Legacy CSS:** never add selectors. When a slice removes the last use of a legacy class, delete that rule from `src/app/legacy/*.css` in the same PR. Before deleting, confirm no remaining use with `rg -n '<class>' src`.
- **Behavior:** no API, route, query-param, or `data-testid` changes unless the slice says so. Keep `*-shell` outside `<Suspense>` and `*-content` inside it. Keep partial-month, pending FX (`describePendingFx`), and stale (>45 days) notices visible.
- **Gates:** `npx eslint <changed files>`, `npx tsc --noEmit`, `npm run build`, `npm run test:review`, `npm run check:file-size`, and the Playwright specs listed in the slice.

### Done Means (applies to every slice, plus the slice's own list)

The builder started the app locally (see below), opened every changed route, and saw it working at 390×844, 960, 961, 1024, and 1280 px widths, with no unintended horizontal overflow. They checked a solo workspace and a 2-member workspace, Hebrew merchant text (`dir="auto"`, LTR numbers), and `prefers-reduced-motion: reduce`. The PR body lists each command run and its pass/skip/fail counts. A spec that skipped for missing data counts as not verified, and the PR body must say so.

## How Browser Checks Run

### Setup

- **E2E (`npm run test:e2e`, `playwright.config.ts`):** runs `tests/e2e/`, one worker, against `http://localhost:3101`. If `PLAYWRIGHT_BASE_URL` is unset, Playwright starts `npm run dev:local -- --port 3101` and reuses an already-running server outside CI. Locally it uses the installed Google Chrome (`channel: "chrome"`).
- **Instant shells (`npm run test:instant`):** `scripts/run-instant-nav.mjs` runs `npm run build` with `EXPOSE_TESTING_API=1 FINAPP_AUTH_MODE=dev FINAPP_IMPORT_STORAGE=local`, then runs `playwright.instant.config.ts`. That config starts `node scripts/dev-local.mjs --production --port 3103` (never reuses a server) and runs the `desktop-chromium` and `mobile-chromium` (Pixel 7) projects.
- **Database:** `scripts/dev-local.mjs` hardcodes `postgres://postgres:postgres@127.0.0.1:54322/postgres`. The `DATABASE_URL` in `.env.example` (port 5432) is not used. If 54322 is not reachable, the script runs `supabase start --exclude logflare,vector`, which needs the Supabase CLI and Docker. It then applies migrations (`scripts/local-database.mjs`), creates the `homebooks_fx_local` login, and starts the FX worker next to Next. No `.env` file is needed: `scripts/check-build-env.mjs` only checks variables in hosted mode.
- **Auth and data:** `FINAPP_AUTH_MODE=dev` auto-creates a solo workspace ("Dev User", ILS) on first request, with no login. No statement fixtures are committed. Feature specs read whatever household data exists through the API (`/api/imports/review`, ...). Several use `test.skip` when the data is missing (`transactions-navigation.spec.ts`), and `review-workflow.spec.ts` needs queued rows, including two with the same merchant. On a fresh database, expect skips and failures until statements are imported. To get a 2-member workspace, add a member in Settings.
- **Fallback without the Supabase CLI (verified 2026-12-04):** plain Postgres works once the Supabase roles exist:

```bash
docker run -d --rm --name homebooks-pg -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:54322:5432 postgres:17
docker exec homebooks-pg psql -U postgres -c "create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;"
npm run dev:local -- --port 3101   # applies migrations; or let Playwright start it
```

Without those three roles, the migrations fail with `role "anon" does not exist`. With them, the full migration ledger applied cleanly through `prepareLocalDatabase`.

### Results On `cursor/ui-track1-completion-plan` (2026-12-04, macOS)

No browser check ran, so #186–#188 are still not verified in a browser.

- `npm ci` failed twice: `registry.npmjs.org` is unreachable from this machine (`curl: (7) Failed to connect to registry.npmjs.org port 443`). About 16 tarballs that were not in the npm cache (`recharts`, `lucide-react`, `tailwindcss`, `sonner`, `tailwind-merge`, ...) failed with `EBADF`, and npm exited with `npm error Exit handler never called!`. `node_modules/.bin` was never linked. The user-level `~/.npmrc` points at a work registry, which was not used for this personal project.
- `npx --no-install playwright test tests/e2e/accessibility.spec.ts` failed with `sh: playwright: command not found`.
- `npm run test:instant` passed `prebuild`, then `next build` failed with `sh: next: command not found`.
- Supabase CLI: not installed. Docker: the daemon was off; Rancher Desktop was started for the fallback test above and stopped afterwards.
- **PR #188 Vercel preview** (`home-books-git-cursor-ui-stack-ha-b8d99d-izzy-zemser-s-projects.vercel.app`): `curl -sI` returns `HTTP/2 302` to `vercel.com/sso-api`, so it is behind Vercel Authentication and not reachable without login. It also uses hosted Supabase, so it is not a target for these checks.

### Commands Each Slice Runs

```bash
npm ci
npx playwright test tests/e2e/accessibility.spec.ts <slice specs>   # port 3101
npm run test:instant                                                # port 3103
```

For viewport, Hebrew, and reduced-motion checks, open `http://localhost:3101` in Chrome DevTools device mode (or with the Playwright MCP). Stop the dev server and any Docker container you started before you finish.
