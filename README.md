# Fin App

Shared finance app for couples and families.

## Documentation

- general design: [docs/general-design.md](./docs/general-design.md)
- general information: [docs/general-information.md](./docs/general-information.md)
- focused budgeting experience spec: [docs/focused-budgeting-experience-spec.md](./docs/focused-budgeting-experience-spec.md)
- schema reference: [docs/schema-reference.md](./docs/schema-reference.md)
- hosted backup and restore runbook: [docs/hosted-backup-restore.md](./docs/hosted-backup-restore.md)
- MCP setup and security: [docs/mcp.md](./docs/mcp.md)
- MCP monthly-close runbook: [docs/mcp-monthly-close-runbook.md](./docs/mcp-monthly-close-runbook.md)
- expected-sources completeness design note: [docs/expected-sources-completeness-design.md](./docs/expected-sources-completeness-design.md)
- implementation plan and progress: [docs/implementation-plan.md](./docs/implementation-plan.md)
- Next.js app shell under `src/app`
- Drizzle schema and migrations under `src/db`

## Dependency installation and upgrades

This repository uses npm with the committed `package-lock.json`. Use `npm ci` for
local, CI, and Vercel installs; do not use Yarn, pnpm, or `npm install` to install
the project from a clean checkout.

Direct dependencies are exact-pinned so a manifest change cannot silently widen the
dependency graph. To perform an intentional upgrade, choose and review the target
version, run `npm install <package>@<version> --save-exact` (and the equivalent
`--save-dev` form for tooling), then commit both `package.json` and
`package-lock.json`. Do not use `npm update` for routine installs.

Apply security updates as soon as they are reviewed. Review Next.js and React
monthly, Supabase and `pg` monthly for security or compatibility releases, and
Drizzle quarterly or when schema tooling requires it. Each upgrade must run the
repository lint, type-check, focused tests, and production build before merging.

## Current focus

The current product loop is:

1. land on a DB-backed home hub at `/`
2. import real bank files through `/transactions`
3. review uncertain classifications in `/transactions/review`
4. validate the ledger and manual-entry flow in `/transactions/all`
5. confirm recurring rules, amount history, and month-aware reporting behave like one connected flow in `/recurring` and `/reports`
6. use `/investments` for saved-holdings composition and first-pass saved activity imports
7. harden the hosted two-user path with Supabase Auth, RLS, and temporary hosted import storage

## Current caveats

- Max charges use the posted shekel amount when available. Enrolled ILS households value foreign settlements at the previous calendar month’s cached rate. Months through August 2026 use the seeded Bank of Israel averages. Later months use Frankfurter’s monthly blend. Missing rates are fetched automatically, and reports show pending amounts separately. Legacy households retain their transaction-month convention
- investment composition is currently estimated from holding names when the source workbook does not expose a dedicated asset-type field
- investment activity imports currently support the checked-in Excellence Excel export and stay local to `/investments`
- provider action labels in that first activity pass are still mapped heuristically into buy, sell, dividend, cash, and tax-or-fee buckets
- hosted Auth and RLS foundations are in code, but still need real Supabase project smoke testing

## Environment note

This repo is pinned to the public npm registry through `.npmrc`.

## Local DB Smoke Test

For the easiest local development workflow, run:

```bash
npm run dev:local
```

This starts the local Supabase/Postgres Docker stack if needed, ensures the Drizzle schema and import catalog are present, and opens the app against the isolated local database. Stop the app with `Ctrl-C`; the Docker database remains available for the next run. Run `supabase stop` when you want to stop the local stack.

The E2E suite uses the same local setup automatically:

```bash
npm run test:e2e
```

The first run may take a few minutes while Docker images and Playwright browsers download.

Install dependencies with `npm ci`, then use `npm run dev:local` for both new and existing local households. The command applies versioned SQL migrations, including the functions, policies and seed records the app uses. It also adopts supported databases previously initialized with `db:push` and preserves their household data. Open [http://localhost:3000](http://localhost:3000) once the app starts.

Notes:

- the app auto-creates a seeded dev user, workspace, and workspace member the first time it resolves the current workspace
- no separate seed command is required for the first smoke test
- the shared shell and `/` home route are DB-backed, so PostgreSQL must be running before the app can render normally

The project runtime is Node 22. Use the version in `.nvmrc` (22.14.0) for local development, CI, and Vercel; `npm ci` is the supported dependency installation command.

Suggested smoke-test flow:

1. Open `/` and confirm the home hub loads with setup and next-action cues.
2. Open `/settings` and confirm the seeded workspace/member context loads.
3. Open `/transactions` and save a real bank import if you have one ready.
4. Open `/transactions/review` and process any uncertain rows, watching the progress cues as the queue shrinks.
5. Open `/transactions/all` and confirm imported rows, search/filtering, saved manual-entry editing, and any FX labels all read clearly.
6. Create a one-time manual entry and save an adjusted-period allocation.
7. Open `/recurring`, save a recurring definition, confirm it appears in reports without a separate generate step, then pause it once and confirm the current report month clears. Correct the amount on the rule and confirm only that period changes; add a later amount and confirm past months stay.
8. Open `/reports` and verify payment-date and adjusted-period views render for the month you just reviewed, including any FX transparency cues for imported rows, recurring rows that were prepared automatically, and the expected queue-cleared/month-aware handoff paths.
9. Open `/investments` and confirm the saved holdings render with estimated asset mix, owner split, top positions, symbol-based rollups, and account-level detail.
10. Preview and save one investment holdings workbook, then confirm the upload flow resets cleanly and the saved snapshot updates the composition view.
11. Preview and save the March investment activity workbook, then confirm the activity period and rows preview correctly, the save succeeds, and the recent saved activity table plus import history update without disturbing the current holdings composition.

## Hosted RLS Smoke Test

Before hosted validation, run:

`npm run hosted:check`

The preflight checks required hosted environment variables, local backup/restore tools, the configured Node runtime, and whether `DATABASE_URL` appears to use a non-bypass runtime database role.

After applying migrations to a Supabase/Postgres database, run:

`DATABASE_URL=postgres://app_role:... npm run smoke:rls`

The smoke test creates two temporary users/workspaces inside one transaction, proves that cross-workspace reads and representative writes are blocked by RLS, and rolls the transaction back. It refuses obvious admin/bypass database users by default so it can catch accidental service-role app traffic.

## Hosted Import Storage

Hosted import saves use Supabase Storage only as temporary processing storage. Set `FINAPP_IMPORT_STORAGE=supabase`, `SUPABASE_IMPORT_BUCKET=import-files`, `NEXT_PUBLIC_SUPABASE_URL`, and server-only `SUPABASE_SECRET_KEY`.

Run `npm run imports:setup-storage` once to create the private bucket if needed. Successful bank and investment imports delete their source object after persistence. Failed imports keep their `tmp/...` source object briefly for debugging; on Vercel, a daily cron job (03:47 UTC, `GET /api/cron/failed-imports`, authenticated with `CRON_SECRET`) deletes those belonging to imports that failed more than `FINAPP_FAILED_IMPORT_FILE_TTL_HOURS` ago (default 24). Import history rows are kept.

To see what would be deleted, run `npm run imports:cleanup-failed -- --dry-run`; without the flag it deletes the files. On hosts other than Vercel, schedule that command. Both read `imports` through the Supabase Data API with `SUPABASE_SECRET_KEY`, because row-level security hides failed imports from the app's own database role, so the `public` schema must stay exposed in the Data API settings.

## Hosted Backup and Restore

Use the manual encrypted `pg_dump` runbook in [docs/hosted-backup-restore.md](./docs/hosted-backup-restore.md) before treating the hosted two-user setup as durable. The runbook covers encrypted backups, checksum verification, local restore drills, and hosted recovery checks.

The repeatable helpers are `npm run backup:create` and `npm run backup:verify`.

## MCP for AI assistants

HomeBooks serves MCP at `/api/mcp` so AI assistants (Cursor, Codex, Claude) can read household reports, accounts, investments, and month completeness, and, once a user allows it in Settings, add one-time manual entries. Assistants connect through Supabase Auth OAuth 2.1 only; there is no static token.

- Setup, access, database logins, safety limits, and known limitations: [docs/mcp.md](./docs/mcp.md)
- Month-end checklist for an assistant: [docs/mcp-monthly-close-runbook.md](./docs/mcp-monthly-close-runbook.md)
- Expected-sources completeness (design only, not implemented): [docs/expected-sources-completeness-design.md](./docs/expected-sources-completeness-design.md)
