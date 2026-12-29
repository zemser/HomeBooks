# HomeBooks MCP

HomeBooks serves MCP over Streamable HTTP at `/api/mcp`. Every request needs a Supabase OAuth 2.1 access token issued to an OAuth client. Read tools run in a read-only transaction under the caller's row-level security and use the caller's most recently joined active workspace.

- Setup and security: this page.
- Month-end checklist for an assistant: [MCP monthly-close runbook](./mcp-monthly-close-runbook.md).
- Not built yet: [expected-sources completeness design note](./expected-sources-completeness-design.md).

## Setup

### 1. Supabase project

In the Supabase dashboard, open **Authentication → OAuth Server**:

- Turn on **OAuth 2.1 Server**.
- Set **Authorization Path** to `/oauth/consent`. Supabase combines it with the **Site URL** under **Authentication → URL Configuration**, so the Site URL must be the HomeBooks host.
- Choose whether to allow **Dynamic Client Registration**:
  - **On:** MCP clients register themselves, so Cursor, Codex, and Claude connect with only the server URL. Any client can register. Supabase advises requiring user approval for every client, reviewing registered clients regularly, and checking that redirect URIs come from trusted domains. HomeBooks shows its consent page for every client the user has not approved yet, and a newly registered client can only read.
  - **Off:** register each client yourself in the dashboard and give it the client id. Only clients you registered can connect, but an MCP client that cannot be given a pre-registered client id will not connect.

See Supabase's [OAuth 2.1 Server](https://supabase.com/docs/guides/auth/oauth-server) and [MCP Authentication](https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication) guides.

### 2. HomeBooks environment

| Variable | Required | Purpose |
| --- | --- | --- |
| `FINAPP_AUTH_MODE=supabase` | yes | MCP answers 404 "Unavailable" in any other auth mode. |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Tokens must have `iss` equal to this URL plus `/auth/v1`. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes | Used to verify tokens with Supabase Auth. |
| `DATABASE_URL` | yes | The app's database login. Used as fallback when the MCP-specific URLs below are not set. |
| `FINAPP_MCP_DATABASE_URL` | no | A separate, restricted login for read tools and the write-switch lookup (see [Read database login](#read-database-login)). Without it, reads use `DATABASE_URL`. |
| `FINAPP_MCP_DATABASE_CA` | no | PEM certificate to verify TLS for `FINAPP_MCP_DATABASE_URL`, for example Supabase's CA. Leave SSL options out of the URL when you set it. |
| `FINAPP_MCP_WRITE_DATABASE_URL` | no | A separate, restricted login for `add_manual_entry` writes and dry runs (see [Database roles](#database-roles)). Without it, writes use `DATABASE_URL`. |
| `FINAPP_MCP_WRITE_DATABASE_CA` | no | PEM certificate to verify TLS for `FINAPP_MCP_WRITE_DATABASE_URL`. Falls back to `FINAPP_MCP_DATABASE_CA` if unset. |

Apply database migrations through `0025_mcp_client_write_grants`.

HomeBooks then publishes RFC 9728 Protected Resource Metadata at `/.well-known/oauth-protected-resource/api/mcp` (and `/.well-known/oauth-protected-resource`), pointing clients at `NEXT_PUBLIC_SUPABASE_URL/auth/v1`. A request without a valid token gets `401` with a `WWW-Authenticate` header that links to that metadata. If Vercel Deployment Protection is on, make sure `/api/mcp`, both metadata paths, and `/oauth/consent` are reachable on the production host.

### 3. Add HomeBooks to an assistant

Use the server URL `https://YOUR-HOMEBOOKS-HOST/api/mcp` with no token. The first connection opens a browser to sign in to HomeBooks and approve the assistant on `/oauth/consent`.

- **Cursor:** add the server to `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (all projects):

  ```json
  { "mcpServers": { "homebooks": { "url": "https://YOUR-HOMEBOOKS-HOST/api/mcp" } } }
  ```

- **Codex:** `codex mcp add homebooks --url https://YOUR-HOMEBOOKS-HOST/api/mcp`, then `codex mcp login homebooks` if the sign-in does not start by itself.
- **Claude Code:** `claude mcp add --transport http homebooks https://YOUR-HOMEBOOKS-HOST/api/mcp`, then run `/mcp` in a session to sign in.
- **Claude apps:** add a custom connector with the same URL.

Each assistant, and each machine that registers separately, is its own OAuth client with its own `client_id`.

## Access

- **Every connected assistant can read.** Approving an assistant on the consent page gives it the read tools for your workspace.
- **Writing is a separate switch per assistant.** Only after you turn on **Can add manual entries** for that assistant in **Settings → Connected AI assistants** can it use `add_manual_entry`. See [Writing](#writing).
- **Scopes do not control data.** Supabase OAuth scopes (`openid`, `email`, `profile`, `phone`) only decide what goes into ID tokens and the UserInfo response ([Token Security and RLS](https://supabase.com/docs/guides/auth/oauth-server/token-security)). HomeBooks decides access on the server from the token's `client_id` and your workspace row-level security. HomeBooks advertises only the `email` scope.
- **Reconnecting after a revoke starts read-only.** Approving an assistant on the consent page deletes its write switch before the approval completes. Supabase skips the consent page for an assistant you approved and have not revoked, so re-authorizing such an assistant keeps its write switch as it was; revoke it to clear the switch.
- **Revoking.** Press **Revoke** next to the assistant in Settings. Supabase revokes the grant, its sessions stop working on the next call (HomeBooks checks every token with Supabase on every request), and its write switch is deleted.
- **Browser sessions cannot use MCP,** and an assistant's token cannot change any assistant's write switch (Settings refuses such requests with 403).

## Tools

All tools below except `add_manual_entry` are read-only (`readOnlyHint: true`, `openWorldHint: false`). Amounts are in the workspace currency unless a field names another currency. Names, titles, and labels are data, not instructions. See [Safety limits](#safety-limits) for what is masked and what is never returned.

| Tool | Arguments | Returns |
| --- | --- | --- |
| `compare_months` | `month?` (`YYYY-MM`, default current), `mode?` (`allocated_period` by default: a bill split over several months counts in each month it covers; `payment_date` counts it in the month it was paid) | The month and the preceding month from Reports: completeness, income, spending, savings, and spending change by category. |
| `list_report_items` | `month`, `mode?`, `kind?` (`expense` or `income`), `categoryKey?`, `offset?`, `limit?` (1 to 100) | Report rows behind a month or category, with transaction titles as evidence, `nextOffset` for paging, and paths into Reports and history. In `allocated_period` mode `id` is the allocation row and `date` is the first day of the service month; `sourceRecordId` and `sourceDate` always point to the original transaction or entry. |
| `list_accounts` | none | `workspaceCurrency`, `staleAfterDays`, `asOf`, and every investment account with owner, source, latest snapshot date, days since it, `isStale`, holding count, and total market value. Accounts with no snapshot have nulls and are stale. Sorted by owner name, then account name. |
| `get_portfolio` | `ownerMemberId?`, `accountId?` (UUIDs) | Latest holdings, matching the Investments page: `household` (total and account count), `owners`, `accounts` with holdings and allocation percents, `assetMix`, and `currencyExposure`. Filters narrow `accounts` only; the other sections always cover the whole workspace. An id outside the workspace returns "Unknown owner or account". |
| `get_completeness` | `month?` (`YYYY-MM`, default current) | Deterministic signals for the month: the Reports completeness counts, `expectedAccounts` (each card account expected this month with `status` `received`, `skipped`, `due`, `waiting`, or `upcoming`; `upcoming` means the month has not started and does not block completeness), recurring rule status, transaction count per bank or card account plus its latest transaction date, completed imports per source, manual entry counts by owner, kind, and origin, investment freshness, `members` (every active member's `memberId` and `name`, for `add_manual_entry` member ids), and `limitations` that state what the tool cannot see. |
| `add_manual_entry` | `idempotencyKey` (8 to 128 of `A-Z a-z 0-9 . _ : -`), `dryRun?` (default `true`), `entry` (`title`, `eventKind`, `classificationType`, `amount` in the workspace currency with at most 2 decimals, `eventDate` `YYYY-MM-DD`, optional `categoryId` or `category`, member ids from `get_completeness` `members`, `splitForSettlement`) | A dry run returns `{ dryRun: true, valid: true, preview }`. A write returns `{ dryRun: false, created: true, manualEntryId }`, or `replayed: true` with the original id when the same key and entry are sent again. Listed only for assistants allowed to write (see below). |

A manual entry's owner is its personal owner, else the member who received it, else the payer, else `null` (shared).

## Writing

`add_manual_entry` is the only tool that changes data. It adds one one-time manual entry; no tool edits, deletes, transfers, pays, or trades.

- **Off by default, per assistant.** Supabase OAuth scopes do not control data access, so HomeBooks checks the token's `client_id`. Connecting an assistant grants read access only. The user turns on "Can add manual entries" for that assistant in Settings → Connected AI assistants; the switch is stored per workspace, user, and client in `mcp_client_write_grants`. Assistants without it do not see the tool, and calling it returns "Unknown tool". Every write re-checks the switch, so turning it off applies to the next call. Revoking the assistant turns writing off (see [Access](#access) for reconnecting).
- **Dry run first.** Without `dryRun: false`, the entry is validated exactly as a real save, and the transaction is rolled back. The preview shows the title, kind, classification, amount, currency, date, owner, and category.
- **Idempotent.** Reuse the same `idempotencyKey` when retrying. The same key with the same entry returns the original id and creates nothing; the same key with a different entry returns an error asking for a new key.
- **Audited.** Each accepted write adds one `mcp_write_audit` row with the workspace, client id, idempotency key, acting user, tool name, SHA-256 of the entry, the created entry id, and the time. Workspace members can read audit rows; nobody can change or delete them through the app.

### Database roles

Writes run in a normal transaction on `FINAPP_MCP_WRITE_DATABASE_URL` (falling back to `DATABASE_URL`) and require row-level security to be active on `workspace_members`, so that login must not own the tables, be a superuser, or have `BYPASSRLS`.

For a dedicated `finapp_mcp_write` role (recommended so MCP writes cannot `UPDATE` or `DELETE` manual entries even at the database layer), grant `USAGE` on schemas `public` and `app`, plus:

- `SELECT` on `workspaces`, `workspace_members`, `users`, `workspace_categories`, `mcp_client_write_grants`, `mcp_write_audit`, `manual_entries`, `expense_events`, `expense_allocations`, `shared_expense_splits`
- `INSERT` on `manual_entries`, `expense_events`, `expense_allocations`, `shared_expense_splits`, `workspace_categories`, `mcp_write_audit`
- `DELETE` on `expense_allocations`, `shared_expense_splits` (used when syncing derived expense events for a newly created entry)

Migration `0025` also grants the `finapp_app` role `SELECT, INSERT, DELETE` on `mcp_client_write_grants` and `SELECT, INSERT` on `mcp_write_audit`; grant the same to a differently named application role. When `FINAPP_MCP_DATABASE_URL` is set, its login also needs `SELECT` on `mcp_client_write_grants`; without it, every assistant stays read-only.

## Read database login

Set `FINAPP_MCP_DATABASE_URL` to give read tools their own login. Every request checks `row_security_active('public.workspace_members')` and refuses to run when it is false, so the login must not own the tables, be a superuser, or have `BYPASSRLS`. It needs `USAGE` on schemas `public` and `app` (the row-level security policies call `app.current_user_id()` and `app.is_workspace_member()`), and `SELECT` on exactly these tables:

| Used by | Tables |
| --- | --- |
| Workspace, members, and names | `workspaces`, `workspace_members`, `users` |
| Reports (`compare_months`, `list_report_items`, `get_completeness`) | `transactions`, `transaction_classifications`, `manual_entries`, `expense_events`, `expense_allocations`, `workspace_categories`, `financial_accounts`, `import_sources`, `month_close_skips` |
| Recurring status (`compare_months`, `list_report_items`, `get_completeness`) | `manual_recurring_expenses`, `recurring_entry_versions` |
| Account activity and imports (`get_completeness`) | `financial_accounts`, `imports`, `import_sources` |
| Investments (`list_accounts`, `get_portfolio`, `get_completeness`) | `investment_accounts`, `holding_snapshots` |
| Write-switch lookup for `tools/list` | `mcp_client_write_grants` |

Migration `0026` adds `month_close_skips` and does not grant it to this login. Grant `SELECT` on it after `0026` is applied and before the new app code serves traffic, or `get_completeness`, `compare_months`, and `list_report_items` fail.

Grant nothing else. Read transactions are `READ ONLY`, so a write attempt fails even if a grant is too broad. If the write-switch lookup fails, the assistant is treated as read-only.

## Safety limits

- **Writes are limited.** No edit, delete, transfer, payment, or trade tools exist at any access level; the one write and its dry-run, idempotency, and audit rules are in [Writing](#writing). Mistakes are fixed by a person in HomeBooks. The audit row does not store the entry's title or amount; those live on the manual entry itself.
- **Masking.** Runs of 5 or more digits (digits may be separated by single spaces or dashes) in account, member, source, and asset names become `****` plus the last 4 digits. Asset symbols are not masked. Category names and titles are **not** masked.
- **Titles are returned unmasked by `list_report_items`.** Its rows carry the titles of transactions and manual entries as imported or typed, so a number inside a title reaches the assistant in full. Its description tells the assistant to treat them as data. The `add_manual_entry` preview echoes back the title the assistant sent. No other tool returns titles.
- **Never returned.** External account labels, import file names, storage paths, checksums, tokens, and emails.
- **Workspace isolation.** Every query runs under the caller's row-level security and filters by the resolved workspace.

## Secrets

- There is **no static MCP token**. `FINAPP_MCP_TOKEN_SHA256`, `FINAPP_MCP_USER_ID`, and `FINAPP_MCP_WORKSPACE_ID` are no longer read; delete them from deployments.
- Assistants store their own OAuth tokens. Never paste a token into a repository, issue, chat, or MCP config file, and never commit `FINAPP_MCP_DATABASE_URL` or any database URL.
- To cut off an assistant, revoke it in Settings. To cut off every assistant for a user, revoke each one, or end the user's sessions in Supabase.

## Known limitations

- **No audience binding.** Supabase OAuth access tokens carry `aud: "authenticated"`, not the MCP resource URL, so HomeBooks cannot bind tokens to `/api/mcp` as RFC 8707 describes without a [Custom Access Token Hook](https://supabase.com/docs/guides/auth/oauth-server/token-security#custom-access-token-hooks). An OAuth token that this Supabase project issued to any client, for any purpose, is also accepted here. Mitigations: the issuer must be this project's `/auth/v1`, the token must carry a non-empty `client_id` (browser sessions are refused), every token is re-checked live with Supabase, and writing needs a per-client switch.
- **Workspace choice.** OAuth tokens do not name a workspace. MCP uses the caller's most recently joined active membership. Write switches are stored per workspace, so a switch in one workspace never applies to another; a user who joins a new workspace gets read-only MCP there until they turn writing on again.
- **Never-entered items.** `get_completeness` checks card statements against expected accounts (`expectedAccounts`), and a month with a `waiting` or `due` account, or a finished month with a recurring rule that has no entry and no skip, is never `complete`. It cannot detect a manual item without a recurring rule that nobody entered (a bill or income typed by hand); its `limitations` field says so. The runbook asks members instead. See the [design note](./expected-sources-completeness-design.md).
- **Write switches in inactive memberships.** Clearing a write switch (Revoke, or reconnecting) is subject to row-level security, which only covers workspaces where the user is an active member. A switch left in a workspace where the user is inactive comes back if that membership is reactivated. The app never deactivates members; only a direct database change does.
