# Fin App

Shared finance app for couples and families.

## Documentation

- general design: [docs/general-design.md](./docs/general-design.md)
- general information: [docs/general-information.md](./docs/general-information.md)
- focused budgeting experience spec: [docs/focused-budgeting-experience-spec.md](./docs/focused-budgeting-experience-spec.md)
- schema reference: [docs/schema-reference.md](./docs/schema-reference.md)
- hosted backup and restore runbook: [docs/hosted-backup-restore.md](./docs/hosted-backup-restore.md)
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

Run `npm run imports:setup-storage` once to create the private bucket if needed. Successful bank and investment imports delete their source object after persistence. Failed imports keep their `tmp/...` source object briefly for debugging; run `npm run imports:cleanup-failed` on a schedule to delete failed source files older than `FINAPP_FAILED_IMPORT_FILE_TTL_HOURS`.

## Hosted Backup and Restore

Use the manual encrypted `pg_dump` runbook in [docs/hosted-backup-restore.md](./docs/hosted-backup-restore.md) before treating the hosted two-user setup as durable. The runbook covers encrypted backups, checksum verification, local restore drills, and hosted recovery checks.

The repeatable helpers are `npm run backup:create` and `npm run backup:verify`.

## Read-only MCP for household reports

The Streamable HTTP endpoint at `/api/mcp` supports **multi-user OAuth 2.1** via Supabase Auth (as well as an optional single-user static bearer token for local or single-owner setups). Every tool call verifies the caller, resolves their active workspace under row-level security, and reads the same monthly report used by the app inside a read-only Postgres transaction.

### Recommended: Multi-user OAuth 2.1 (Supabase Auth)

Any signed-in HomeBooks user can connect MCP-compatible AI assistants (Cursor, Codex, Claude, VS Code) across multiple laptops without copying manual tokens:

1. In your Supabase project dashboard, go to **Authentication → OAuth Server**:
   - Enable **OAuth 2.1 Server**
   - Enable **Dynamic Client Registration**
   - Set **Authorization Path** to `/oauth/consent` (combined with your Site URL under **Authentication → URL Configuration**)
2. Deploy HomeBooks with `FINAPP_AUTH_MODE=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. HomeBooks automatically publishes RFC 9728 Protected Resource Metadata at `/.well-known/oauth-protected-resource/api/mcp` (and `/.well-known/oauth-protected-resource`) and serves the consent UI at `/oauth/consent`.
3. In any MCP client, add the remote server URL `https://YOUR-HOMEBOOKS-HOST/api/mcp` with no manual token. For example, in Codex:

   ```sh
   codex mcp add homebooks --url https://YOUR-HOMEBOOKS-HOST/api/mcp
   ```

   When the assistant connects, it opens your browser to sign into HomeBooks and approve read-only report access. Users can review and revoke connected assistants anytime on `/settings` (revocation invalidates active OAuth sessions immediately).

Ask “What changed since last month? Show the transactions behind the largest spending change in both months, and flag pending reviews.” The tools default to payment-date reporting. Ask for allocated-period mode to compare allocated amounts. The current month includes its available records and is compared to the entire previous month. For two closed calendar months, name the later month explicitly. Transaction history links are available for imported rows, and the report link also covers manual entries.

### Optional: Static bearer token (single-owner fallback)

For local development or single-owner environments without OAuth 2.1, you can still configure a static server-side token:

1. Generate a random token locally with `openssl rand -hex 32` and save it privately as `HOMEBOOKS_MCP_TOKEN`.
2. Compute its digest with `printf '%s' "$HOMEBOOKS_MCP_TOKEN" | openssl dgst -sha256` and set `FINAPP_MCP_TOKEN_SHA256`, `FINAPP_MCP_USER_ID`, and `FINAPP_MCP_WORKSPACE_ID` server-side.
3. Register the MCP server with `--bearer-token-env-var HOMEBOOKS_MCP_TOKEN`.

### Hosted security & database login

For hosted use, run HomeBooks in Supabase auth mode with its normal restricted application database role. The MCP route verifies that row security is active on `workspace_members`. A Vercel-protected deployment also requires authorization at the Vercel layer before traffic can reach HomeBooks, so ensure `/api/mcp` and `/.well-known/oauth-protected-resource` are reachable on your intended production host. [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection) · [Supabase OAuth 2.1 Server](https://supabase.com/docs/guides/auth/oauth-server) · [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)

Set the server-only `FINAPP_MCP_DATABASE_URL` when MCP uses a separate, restricted Postgres login. Grant that login `SELECT` on the report tables and keep RLS active. To verify TLS with Supabase's private CA, set `FINAPP_MCP_DATABASE_CA` to the PEM certificate and omit SSL options from the URL. When `FINAPP_MCP_DATABASE_URL` is unset, MCP uses the app's `DATABASE_URL` and still requires RLS.
