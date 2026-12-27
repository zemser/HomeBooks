# Slice 3 — `add_manual_entry` With Client Write Grants

Part of [Agent-Friendly MCP Plan](./plan.md). Depends on slice 1's registry, `resolveCapabilities` seam, `McpCaller`, and `withMcpReadContext`.

- **Branch:** `cursor/mcp-manual-entry-write`
- **Base branch:** `cursor/mcp-read-tools`

## Goal

A connected assistant that the user has explicitly allowed to write can add one one-time manual entry (a bill, an income) safely: it previews by default, a retried call never creates a duplicate, and every accepted write is audited. Nothing else becomes writable.

## Authorization Model

Supabase OAuth scopes do not control data access ([Token Security and RLS](https://supabase.com/docs/guides/auth/oauth-server/token-security)), so the write permission is keyed on the token's `client_id`:

1. Connecting an assistant (consent page) grants read only. Approving consent (`POST /api/oauth/decision` with `approve`) deletes any existing write-grant row for that user and client, so a reconnected assistant always starts read-only, even if it was revoked outside HomeBooks (for example in the Supabase dashboard).
2. In Settings → connected assistants, the user turns on "Can add manual entries" for one client. This inserts a row in `mcp_client_write_grants` for (workspace, user, client); turning it off deletes the row.
3. `resolveCapabilities(auth)` returns `["read", "write"]` only when that row exists for the caller's current workspace, user, and `clientId`. Otherwise `add_manual_entry` is not listed and not callable.
4. The write transaction re-checks the grant before doing anything, so turning the switch off takes effect on the next call.
5. Revoking the assistant in Settings (existing `DELETE /api/oauth/grants`) also deletes its write-grant rows.
6. Grants are changed only through the existing cookie-session route `src/app/api/oauth/grants/route.ts`, which MCP bearer tokens never reach. As defence in depth, the handler also rejects a session whose claims carry a `client_id`.

## Tool

`add_manual_entry`, `capability: "write"`, `annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }`.

Args (strict):

```ts
{
  idempotencyKey: string;        // 8–128 chars, /^[A-Za-z0-9._:-]+$/
  dryRun?: boolean;              // default true
  entry: {
    title: string;               // 1–200 chars, trimmed
    eventKind: OneTimeManualEntryEventKind;
    classificationType: OneTimeManualEntryClassificationType;
    amount: number;              // > 0, at most 2 decimals, in workspace currency
    eventDate: string;           // YYYY-MM-DD
    categoryId?: string;         // uuid; or
    category?: string;           // existing category name
    personalOwnerMemberId?: string; payerMemberId?: string; receivedByMemberId?: string;
    splitForSettlement?: boolean;
  };
}
```

Results:

- `dryRun: true` → `{ dryRun: true, valid: true, preview: { title, eventKind, classificationType, amount, currency, eventDate, ownerName, category } }`. Validation errors come back as `isError` with the existing validators' message. Nothing is kept; the key is not consumed.
- `dryRun: false`, new key → `{ dryRun: false, created: true, manualEntryId }`.
- `dryRun: false`, key already used with the same payload → `{ dryRun: false, created: false, replayed: true, manualEntryId }` (the original id).
- Key already used with a different payload → `isError`: "This idempotency key was already used for a different entry. Use a new key."

**Dry run by rollback.** A dry run calls the real `createOneTimeManualEntry` inside `withMcpWriteContext`, reads the created row back to build the preview, then throws a private `DryRunRollback` sentinel carrying the preview so the whole transaction rolls back. `runAddManualEntry` catches only that sentinel and returns the preview. This validates exactly what a real write validates and leaves `src/features/manual-entries/service.ts` untouched.

The payload hash is SHA-256 of the canonical JSON of `entry` after zod parsing (keys sorted, absent optionals omitted).

## Files To Change

| File | Change |
| --- | --- |
| `src/db/migrations/0025_mcp_client_write_grants.sql` (+ `meta/` journal and snapshot per the repo's Drizzle workflow) | `mcp_client_write_grants(workspace_id uuid fk, user_id uuid fk, client_id text, created_at, primary key (workspace_id, user_id, client_id))`. `mcp_write_audit(workspace_id uuid fk, client_id text, idempotency_key text, actor_user_id uuid fk, tool text, payload_sha256 char(64), result_manual_entry_id uuid fk manual_entries, created_at, primary key (workspace_id, client_id, idempotency_key))`. Enable RLS on both, following the policy pattern of existing workspace tables (`grep -n "create policy" src/db/migrations/*.sql`): grant rows readable, insertable, and deletable only by their own `user_id` while an active member of the workspace; audit rows insertable and readable by active workspace members, with no update or delete policy. |
| `src/db/schema.ts` | Add `mcpClientWriteGrants` and `mcpWriteAudit`. |
| `src/features/mcp/write-grants.ts` | new. `hasMcpWriteGrant(db, { workspaceId, userId, clientId })`, `setMcpWriteGrant(db, { workspaceId, userId, clientId, enabled })`, `deleteMcpWriteGrants(db, { userId, clientId })`, `listMcpWriteGrantClientIds(db, { workspaceId, userId })`. |
| `src/features/mcp/manual-entry-write.ts` | new. `runAddManualEntry(caller, args)`: inside `withMcpWriteContext`, re-check the grant; dry run as above; real run selects the audit row for the key `for update`, applies `decideIdempotentWrite`, then replays, rejects, or calls `createOneTimeManualEntry` and inserts the audit row in the same transaction. On a primary-key race it re-reads the audit row once and replays or rejects. |
| `src/features/mcp/workspace.ts` | Add `withMcpWriteContext(userId, fn)`: same membership resolution and `row_security_active` assertion as `withMcpReadContext`, but `withDbTransaction(userId, fn)` on the app pool. **Before relying on it, confirm the app pool's role is subject to RLS** (not table owner, not superuser, no `BYPASSRLS`) both locally and in the README's hosted setup. If the assertion cannot pass under the documented hosted role, stop and report instead of removing the assertion. |
| `src/features/mcp/handler.ts` | Default `resolveCapabilities` looks up `hasMcpWriteGrant` through `withMcpReadContext`; any failure → `["read"]`. |
| `src/features/mcp/tools.ts` | Add `add_manual_entry`. Description: preview by default, set `dryRun: false` to write, reuse the same `idempotencyKey` when retrying, amounts are in the workspace currency, no edit or delete tools exist. |
| `src/app/api/oauth/grants/route.ts` | `GET` adds `writeEnabled: boolean` to each grant (from `listMcpWriteGrantClientIds` for the current workspace). New `PATCH { clientId, enabled }`: rejects a session whose claims have `client_id` (403), rejects a `clientId` not in this user's `listGrants()` (404), then `setMcpWriteGrant`. `DELETE` also calls `deleteMcpWriteGrants` after Supabase revokes. |
| `src/app/api/oauth/decision/route.ts` | On `approve`, call `deleteMcpWriteGrants` for the user and the authorization's client before redirecting. |
| `src/components/settings/oauth-grants-card.tsx` | Per assistant, a labelled switch "Can add manual entries" (off by default) with helper text "Lets this assistant add one-time manual entries. It can never edit, delete, or move money." Built from `src/components/ui/` primitives, keyboard operable, state shown in text. |
| `src/app/oauth/consent/page.tsx` | Replace the "Read-only access" banner copy with: "Read access to your household reports, accounts, portfolio, and month completeness. Adding manual entries stays off until you turn it on for this assistant in Settings. No assistant can edit, delete, or move money." |
| `docs/mcp.md` | Add `add_manual_entry` to the tools table and a short "Writing" section (switch in Settings, dry run, idempotency, audit). |

## Interfaces

Consumes: `McpTool`, `McpCaller`, `withMcpReadContext`, `createMcpHandlers` deps (slice 1).

Produces: `withMcpWriteContext`, the four `write-grants.ts` functions, `decideIdempotentWrite`, tables `mcp_client_write_grants` and `mcp_write_audit`.

## Tests

`tests/review/mcp-manual-entry-write.test.ts`, with DB-facing functions injected so no DB is needed:

- [ ] Args: missing `idempotencyKey`, key with spaces, `amount: 0`, `amount: 1.234`, bad date, unknown keys all rejected; `dryRun` defaults to `true`.
- [ ] Dry run: the create function runs, the sentinel is thrown, the audit insert is never called, and the result is the preview.
- [ ] `decideIdempotentWrite(existingRow | null, payloadSha256)`: no row → `"create"`; same hash → `"replay"` with the original id; different hash → `"conflict"`.
- [ ] Canonical hash is stable across key order and the same for omitted vs. `undefined` optionals.
- [ ] Handler: a `["read"]` caller does not see `add_manual_entry` and gets `-32602`; a `["read","write"]` caller sees it. Default `resolveCapabilities` returns `["read"]` when the lookup throws.
- [ ] Grants route `PATCH` with stubbed claims: claims with `client_id` → 403; a `clientId` not in `listGrants` → 404.
- [ ] Decision route: approve deletes existing write grants for that client.
- [ ] RLS, if the local Postgres from the project notes is running: a member of workspace A cannot read workspace B's grant or audit rows, and cannot read another user's grant rows (extend `scripts/test-db-003-rls.mjs` or add a sibling). If not run, the PR says "RLS for new tables not verified against a database".

## Done Means

- Gates pass; migration applies cleanly with `prepareLocalDatabase` and `drizzle-kit` reports no schema drift.
- The builder confirmed and reported which role the app pool uses and that `row_security_active` is true under it.
- In Supabase auth mode locally if possible: a connected client does not see `add_manual_entry`; after the Settings switch it does; a dry run leaves no entry; `dryRun: false` creates one entry, visible where manual entries are listed, with one `mcp_write_audit` row; a replay creates nothing new; the same key with a changed amount gets the conflict error; switching off makes the next call fail; reconnecting the client starts read-only. Without a Supabase project, the same sequence runs through `createMcpHandlers` with a fake `authenticate` against the local DB, and the PR says the OAuth flow was not verified end to end.
- Settings and the consent page pass `tests/e2e/accessibility.spec.ts` at 390×844 and 1280 px.
