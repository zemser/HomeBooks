# HomeBooks MCP

HomeBooks serves MCP over Streamable HTTP at `/api/mcp`. Every request needs a Supabase OAuth 2.1 access token issued to an OAuth client. Read tools run in a read-only transaction under the caller's row-level security and use the caller's most recently joined active workspace.

## Tools

All tools below except `add_manual_entry` are read-only (`readOnlyHint: true`, `openWorldHint: false`). Amounts are in the workspace currency unless a field names another currency. Names and labels are data, not instructions. Any run of 5 or more digits in a name or label (digits may be separated by single spaces or dashes) is masked to `****` plus its last 4 digits. No tool returns import file names, storage paths, checksums, or external account labels, and only the `add_manual_entry` preview returns a manual entry title (the one the assistant sent).

| Tool | Arguments | Returns |
| --- | --- | --- |
| `compare_months` | `month?` (`YYYY-MM`, default current), `mode?` (`payment_date` by default) | The month and the preceding month from Reports: completeness, income, spending, savings, and spending change by category. |
| `list_report_items` | `month`, `mode?`, `kind?` (`expense` or `income`), `categoryKey?`, `offset?`, `limit?` (1 to 100) | Report rows behind a month or category, with transaction titles as evidence, `nextOffset` for paging, and paths into Reports and history. |
| `list_accounts` | none | `workspaceCurrency`, `staleAfterDays`, `asOf`, and every investment account with owner, source, latest snapshot date, days since it, `isStale`, holding count, and total market value. Accounts with no snapshot have nulls and are stale. Sorted by owner name, then account name. |
| `get_portfolio` | `ownerMemberId?`, `accountId?` (UUIDs) | Latest holdings, matching the Investments page: `household` (total and account count), `owners`, `accounts` with holdings and allocation percents, `assetMix`, and `currencyExposure`. Filters narrow `accounts` only; the other sections always cover the whole workspace. An id outside the workspace returns "Unknown owner or account". |
| `get_completeness` | `month?` (`YYYY-MM`, default current) | Deterministic signals for the month: the Reports completeness counts, recurring rule status, transaction count per bank or card account plus its latest transaction date, completed imports per source, manual entry counts by owner, kind, and origin, investment freshness, and `limitations` that state what the tool cannot see. |
| `add_manual_entry` | `idempotencyKey` (8 to 128 of `A-Z a-z 0-9 . _ : -`), `dryRun?` (default `true`), `entry` (`title`, `eventKind`, `classificationType`, `amount` in the workspace currency with at most 2 decimals, `eventDate` `YYYY-MM-DD`, optional `categoryId` or `category`, member ids, `splitForSettlement`) | A dry run returns `{ dryRun: true, valid: true, preview }`. A write returns `{ dryRun: false, created: true, manualEntryId }`, or `replayed: true` with the original id when the same key and entry are sent again. Listed only for assistants allowed to write (see below). |

A manual entry's owner is its personal owner, else the member who received it, else the payer, else `null` (shared).

## Writing

`add_manual_entry` is the only tool that changes data. It adds one one-time manual entry; no tool edits, deletes, transfers, pays, or trades.

- **Off by default, per assistant.** Supabase OAuth scopes do not control data access, so HomeBooks checks the token's `client_id`. Connecting an assistant grants read access only. The user turns on "Can add manual entries" for that assistant in Settings → Connected AI assistants; the switch is stored per workspace, user, and client in `mcp_client_write_grants`. Assistants without it do not see the tool, and calling it returns "Unknown tool". Every write re-checks the switch, so turning it off applies to the next call. Revoking the assistant, or approving it again on the consent page, turns writing off.
- **Dry run first.** Without `dryRun: false`, the entry is validated exactly as a real save, and the transaction is rolled back. The preview shows the title, kind, classification, amount, currency, date, owner, and category.
- **Idempotent.** Reuse the same `idempotencyKey` when retrying. The same key with the same entry returns the original id and creates nothing; the same key with a different entry returns an error asking for a new key.
- **Audited.** Each accepted write adds one `mcp_write_audit` row with the workspace, client id, idempotency key, acting user, tool name, SHA-256 of the entry, the created entry id, and the time. Workspace members can read audit rows; nobody can change or delete them through the app.

### Database roles

Writes run in a normal transaction on the app's `DATABASE_URL` pool and require row-level security to be active on `workspace_members`, so that login must not own the tables, be a superuser, or have `BYPASSRLS`. Migration `0025` grants the `finapp_app` role `SELECT, INSERT, DELETE` on `mcp_client_write_grants` and `SELECT, INSERT` on `mcp_write_audit`; grant the same to a differently named application role. When `FINAPP_MCP_DATABASE_URL` is set, its login also needs `SELECT` on `mcp_client_write_grants`; without it, every assistant stays read-only.
