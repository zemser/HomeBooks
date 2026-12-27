# Agent-Friendly MCP Plan

> **For agentic workers:** each slice is built by one fresh session using superpowers:executing-plans (or subagent-driven-development) against its slice file. Steps in slice files are checklists.

**Goal:** HomeBooks becomes the shared source of truth that AI agents read and help keep complete through MCP, safely.

**Architecture:** Keep the existing Streamable HTTP endpoint `/api/mcp` and Supabase Auth OAuth 2.1 server. Move tools into a small registry where each tool declares a `read` or `write` capability. Reads run in the existing read-only RLS transaction; the one write runs in a normal RLS transaction and is gated by a per-client write grant the user turns on in Settings.

**Tech Stack:** Next.js 16 route handlers, `@supabase/supabase-js` 2.112 (`auth.getClaims`, `auth.getUser`, `auth.oauth.*`), Drizzle + Postgres RLS (`app.current_user_id`), `zod/v4`, `tsx --test`.

**Spec:** the capabilities handoff (owner-provided, not committed), the decision below, and the Supabase docs [MCP Authentication](https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication) and [Token Security and RLS](https://supabase.com/docs/guides/auth/oauth-server/token-security).

## Decision

Agreed with the owner on 2026-12-27.

HomeBooks becomes the shared source of truth that AI agents read and help complete through MCP, safely. MCP auth is **OAuth 2.1 through Supabase Auth only**: the static `FINAPP_MCP_TOKEN_SHA256` token is removed, tokens are verified with `getClaims` plus a live `getUser` check, and a token without a `client_id` claim (a plain browser session) is rejected. Because Supabase OAuth scopes control OIDC data and not data access, HomeBooks enforces access per `client_id` on the server: every connected client can read, and a client can write only after the user turns on writing for that client in Settings. New read tools: `list_accounts`, `get_portfolio`, `get_completeness`, with long digit runs masked. One write tool: `add_manual_entry`, dry-run by default, idempotency key required, every accepted write audited. No edit, delete, transfer, payment, or trade tool at any capability. Expected-sources completeness ships as a design note only. Everything is general (any workspace, members, sources), with no personal data in code, seeds, or fixtures.

## Slices

Stacked. Each slice is one PR based on the previous slice's branch. Agents do not merge.

| # | Slice | Branch | Base branch | Plan |
| --- | --- | --- | --- | --- |
| 0 | This plan | `cursor/mcp-agent-plan` | `master` | this file |
| 1 | OAuth-only auth and tool registry | `cursor/mcp-oauth-only` | `cursor/mcp-agent-plan` | [01](./01-oauth-only-and-registry.md) |
| 2 | Read tools: `list_accounts`, `get_portfolio`, `get_completeness` | `cursor/mcp-read-tools` | `cursor/mcp-oauth-only` | [02](./02-read-tools.md) |
| 3 | `add_manual_entry` with client write grants | `cursor/mcp-manual-entry-write` | `cursor/mcp-read-tools` | [03](./03-manual-entry-write.md) |
| 4 | Setup docs, agent runbook, expected-sources design note | `cursor/mcp-docs` | `cursor/mcp-manual-entry-write` | [04](./04-runbook-and-design-note.md) |

Each code slice adds its own section to `docs/mcp.md`; slice 4 adds setup, the runbook, and the design note.

Slice 3 adds migration `0025`. On 2026-12-27 no open branch adds a migration (latest on `master` is `0024_workspace_fx_repairs.sql`); recheck before pushing slice 3.

## Shared Invariants

- **Read `AGENTS.md` first.** Next.js 16 differs from training data; read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` before touching route handlers.
- **One auth path.** Every MCP request goes through `authenticateMcpRequest` in `src/features/mcp/oauth.ts`. No other bearer scheme is accepted.
- **Capability is decided on the server per call.** `tools/list` shows only tools the caller may call; `tools/call` re-checks. A read-only client gets the same "Unknown tool" error for a write tool as for a tool that does not exist.
- **Reads stay read-only.** Read tools run through `withDbTransaction(userId, fn, { readOnly: true, connectionString: FINAPP_MCP_DATABASE_URL, ... })` and keep the `row_security_active('public.workspace_members')` assertion.
- **No secrets out.** Tool output never includes `externalAccountLabel`, storage paths, file names, checksums, tokens, or user emails. Any free-text label goes through `maskDigitRuns` (slice 2). The existing `list_report_items` returns transaction titles as evidence and its description tells the agent to treat them as data; new tools do not return free-text titles.
- **General only.** No member names, provider account numbers, or amounts from real data in code, tests, seeds, or docs examples.
- **Money.** Reuse the server functions the app already uses (`buildInvestmentPortfolioReport`, `getMonthlyReport`) so MCP numbers match the UI. Return amounts as the strings or numbers those functions already produce; do not recompute.
- **20,000-byte staged-file limit** (`npm run check:file-size`). Keep `src/app/api/mcp/route.ts` a thin handler; logic lives in `src/features/mcp/`.

## How Each Slice Is Verified

Same toolchain as Track 1 and 2 (see the project's [local toolchain](../ui-redesign/track-1-completion.md#local-toolchain)):

```bash
export PATH=/Users/izzyz/private/finApp-worktrees/.tools/node-x64/bin:$PATH
arch -x86_64 node node_modules/.bin/eslint <changed files>
arch -x86_64 node node_modules/.bin/tsc --noEmit
arch -x86_64 npm run build
arch -x86_64 npm run test:review
arch -x86_64 npm run check:file-size
```

Slices that change Settings or the consent page also run `tests/e2e/accessibility.spec.ts` and the spec that covers Settings. Pre-existing failures are listed as such in the PR body with the failing test names. Each PR body reports every command verbatim with pass/skip/fail counts.

**Review:** one fresh Bugbot reviewer per PR, with simplicity in its custom instructions. One more review only if the fix commit changes app code.

**Pre-production check:** per slice, against a local build (`next start`) with a local Supabase-mode setup where possible. The OAuth flow itself needs a Supabase project with OAuth 2.1 Server enabled; if the builder has none, the slice says "OAuth flow not verified end to end" and relies on unit tests with a stubbed Supabase client.

**Production check (after the owner merges):** the owner connects an MCP client to production; the agent calls `list_accounts`, `get_portfolio`, `get_completeness`, and a dry-run `add_manual_entry`. Real writes on production need the owner's go.

## Known Limitations (Accepted)

- **Audience.** Supabase OAuth access tokens carry `aud: "authenticated"`, not the MCP resource URL, so HomeBooks cannot do RFC 8707 audience binding without a Custom Access Token Hook. Mitigation: require `client_id`, check the token issuer is this project's `/auth/v1`, and gate writes per client. A hook is out of scope.
- **Workspace choice.** OAuth tokens do not name a workspace. As today, MCP uses the caller's most recently joined active membership. Write grants are stored per workspace, so a write grant in one workspace never applies to another.

## Open Questions For The Owner

None blocking. Masking keeps the last 4 digits of any run of 5 or more digits (`****1234`); say if you want full masking instead.
