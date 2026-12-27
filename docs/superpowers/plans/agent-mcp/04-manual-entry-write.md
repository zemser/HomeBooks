# Slice 4 — `add_manual_entry` With Client Write Grants

Part of [Agent-Friendly MCP Plan](./plan.md). Depends on slice 1's registry, `resolveCapabilities` seam, and `McpCaller`.

- **Branch:** `cursor/mcp-manual-entry-write`
- **Base branch:** `cursor/mcp-completeness`

## Goal

A connected assistant that the user has explicitly allowed to write can add one one-time manual entry (a bill, an income) safely: it previews by default, a retried call never creates a duplicate, and every accepted write is audited. Nothing else becomes writable.

## Authorization Model

Supabase OAuth scopes do not control data access ([Token Security and RLS](https://supabase.com/docs/guides/auth/oauth-server/token-security)), so the write permission is keyed on the token's `client_id`:

1. Connecting an assistant (consent page) grants read only.
2. In Settings → connected assistants, the user turns on "Can add manual entries" for one client. This stores an active row in `mcp_client_write_grants` for (workspace, user, client).
3. `resolveCapabilities(auth)` returns `["read", "write"]` only when that row exists for the caller's current workspace, user, and `clientId`. `tools/list` then shows `add_manual_entry`; otherwise it is invisible and uncallable.
4. The write transaction re-checks the grant before inserting, so a grant turned off mid-session takes effect on the next call.
5. Revoking the assistant in Settings (existing `DELETE /api/oauth/grants`) also ends its write grant.
6. Only a direct browser session can change write grants: `PUT /api/oauth/grants/write` rejects any token that carries a `client_id`, so an assistant cannot grant itself write.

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

- `dryRun: true` → `{ dryRun: true, valid: true, preview: { title, eventKind, classificationType, amount, currency, eventDate, ownerName, category }, idempotencyKeyUsed: boolean }`. Validation errors come back as `isError` with the message from the existing validators. Nothing is written; the key is not consumed.
- `dryRun: false`, new key → `{ dryRun: false, created: true, manualEntryId }`.
- `dryRun: false`, key already used with the same payload → `{ dryRun: false, created: false, replayed: true, manualEntryId }` (the original id).
- Key already used with a different payload → `isError`: "This idempotency key was already used for a different entry. Use a new key."

The payload hash is SHA-256 of the canonical JSON of `entry` after zod parsing (keys sorted, absent optionals omitted).

## Files To Change

| File | Change |
| --- | --- |
| `src/db/migrations/0025_mcp_client_write_grants.sql` (+ `meta/` journal and snapshot per the repo's Drizzle workflow) | new tables. `mcp_client_write_grants(id uuid pk, workspace_id uuid fk, user_id uuid fk, client_id text not null, created_at, revoked_at null)` with a partial unique index on `(workspace_id, user_id, client_id) where revoked_at is null`. `mcp_write_audit(id uuid pk, workspace_id uuid fk, actor_user_id uuid fk, client_id text not null, tool text not null, idempotency_key text not null, payload_sha256 char(64) not null, result_manual_entry_id uuid fk manual_entries, created_at)` with unique `(workspace_id, client_id, idempotency_key)`. Enable RLS on both, following the policy pattern used by existing workspace tables (`grep -n "create policy" src/db/migrations/*.sql`): grants are readable and writable only by their own `user_id` while an active workspace member; audit rows are insertable and readable by active workspace members, with no update or delete policy. |
| `src/db/schema.ts` | Add `mcpClientWriteGrants` and `mcpWriteAudit` tables matching the migration. |
| `src/features/manual-entries/service.ts` | Extract the validation and normalization half of `createOneTimeManualEntry` into `prepareOneTimeManualEntry(context, input, db)`, which returns the values to insert plus display names. `createOneTimeManualEntry` calls it, so UI behavior is unchanged. If the file passes 16,000 bytes, move the extracted function to `src/features/manual-entries/prepare.ts`. |
| `src/features/mcp/write-grants.ts` | new. `hasActiveMcpWriteGrant(db, { workspaceId, userId, clientId })`, `setMcpWriteGrant(db, { workspaceId, userId, clientId, enabled })`, `revokeMcpWriteGrants(db, { userId, clientId })`. |
| `src/features/mcp/manual-entry-write.ts` | new. `runAddManualEntry(caller, args)`: dry run uses `withMcpReadContext` + `prepareOneTimeManualEntry` + an audit lookup for `idempotencyKeyUsed`; real run uses `withMcpWriteContext`, re-checks the grant, selects the audit row for the key `for update`, replays or rejects or calls `createOneTimeManualEntry` and inserts the audit row in the same transaction. On a unique-violation race it re-reads the audit row once and replays or rejects. |
| `src/features/mcp/workspace.ts` | Add `withMcpWriteContext(userId, fn)`: same membership resolution and RLS assertion as `withMcpReadContext`, but `withDbTransaction(userId, fn)` on the app pool (not read-only, not `FINAPP_MCP_DATABASE_URL`). |
| `src/features/mcp/handler.ts` | Default `resolveCapabilities` looks up `hasActiveMcpWriteGrant` through `withMcpReadContext`; any lookup failure → `["read"]`. |
| `src/features/mcp/tools.ts` | Add `add_manual_entry`. Description states: preview by default, set `dryRun: false` to write, reuse the same `idempotencyKey` when retrying, amounts are in the workspace currency, and there are no edit or delete tools. |
| `src/app/api/oauth/grants/write/route.ts` | new. `PUT { clientId, enabled }`. Requires Supabase auth mode and a session whose claims have no `client_id`; checks `clientId` is in `supabase.auth.oauth.listGrants()` for this user; resolves the current workspace the same way Settings does; calls `setMcpWriteGrant`. `GET` returns the client ids with an active write grant for the current workspace. |
| `src/app/api/oauth/grants/route.ts` | `DELETE` also calls `revokeMcpWriteGrants` for that client after Supabase revokes it. |
| `src/components/settings/oauth-grants-card.tsx` | Per connected assistant, a labelled switch "Can add manual entries" (off by default) with helper text "Lets this assistant add one-time manual entries. It can never edit, delete, or move money." Uses existing `src/components/ui/` primitives. Keyboard operable, state in text as well as the switch. |
| `src/app/oauth/consent/page.tsx` | Replace the "Read-only access" banner copy with: "Read access to your household reports, accounts, portfolio, and month completeness. Adding manual entries stays off until you turn it on for this assistant in Settings. No assistant can edit, delete, or move money." |

## Interfaces

Consumes: `McpTool`, `McpCaller`, `withMcpReadContext`, `createMcpHandlers` deps (slice 1).

Produces: `withMcpWriteContext`, `hasActiveMcpWriteGrant`, `setMcpWriteGrant`, `revokeMcpWriteGrants`, `prepareOneTimeManualEntry`, and tables `mcp_client_write_grants`, `mcp_write_audit` (slice 5 documents them).

## Tests

`tests/review/mcp-manual-entry-write.test.ts` (inject the DB-facing functions so no DB is needed; the idempotency decision is a pure function `decideIdempotentWrite(existingAuditRow | null, payloadSha256)` → `"create" | "replay" | "conflict"`):

- [ ] Args: missing `idempotencyKey` rejected; key with spaces rejected; `amount: 0`, `amount: 1.234`, bad date rejected; unknown keys rejected; `dryRun` defaults to `true`.
- [ ] Dry run never calls the create or audit-insert functions.
- [ ] `decideIdempotentWrite`: no row → create; same hash → replay with original id; different hash → conflict.
- [ ] Canonical hash is stable across key order and identical for omitted vs. `undefined` optionals.
- [ ] Handler: `["read"]` caller does not see `add_manual_entry` and gets `-32602` calling it; `["read","write"]` caller sees it.
- [ ] Default `resolveCapabilities` returns `["read"]` when the grant lookup throws.
- [ ] `PUT /api/oauth/grants/write` rejects a token with a `client_id` claim (403) and a `clientId` the user has not connected (404).
- [ ] RLS (only if the local Postgres from the project notes is running): extend `scripts/test-db-003-rls.mjs` or add a sibling script so a member of workspace A cannot read workspace B's grants or audit rows. If not run, the PR says "RLS for new tables not verified against a database".

## Done Means

- Gates pass; migration applies cleanly on the local Postgres (`prepareLocalDatabase`), and `drizzle-kit` reports no schema drift.
- The builder, in Supabase auth mode locally if possible: connected a client, confirmed `add_manual_entry` is absent; turned on the Settings switch, confirmed it appears; ran a dry run and saw nothing created; ran with `dryRun: false` and saw the entry on `/transactions` (or wherever manual entries list) and one `mcp_write_audit` row; replayed the same call and saw no second entry; changed the amount with the same key and got the conflict error; turned the switch off and confirmed the next call fails. Without a Supabase project, the same sequence runs through `createMcpHandlers` with a fake `authenticate` against the local DB, and the PR says the OAuth flow was not verified end to end.
- Settings and consent page pass `tests/e2e/accessibility.spec.ts` at 390×844 and 1280 px.
