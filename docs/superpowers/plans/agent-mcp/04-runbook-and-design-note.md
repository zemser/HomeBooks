# Slice 4 — Setup Docs, Agent Runbook, Expected-Sources Design Note

Part of [Agent-Friendly MCP Plan](./plan.md). Depends on the tool names and fields from slices 1–3; `docs/mcp.md` already has the tools table and the "Writing" section from slices 2 and 3.

- **Branch:** `cursor/mcp-docs`
- **Base branch:** `cursor/mcp-manual-entry-write`

## Goal

A person can set up and secure HomeBooks MCP from the docs alone, an agent can run a monthly close from the runbook, and the owners have a design note for expected-sources completeness. Docs only: no code changes.

## Files To Change

| File | Change |
| --- | --- |
| `README.md` | Replace the MCP section with a short overview linking to `docs/mcp.md`. |
| `docs/mcp.md` | Add **Setup** (Supabase dashboard: enable OAuth 2.1 Server, authorization path `/oauth/consent`, dynamic client registration on or off with Supabase's trade-offs; env vars `FINAPP_AUTH_MODE=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, optional `FINAPP_MCP_DATABASE_URL`, `FINAPP_MCP_DATABASE_CA`; adding the server in Cursor, Codex, Claude), **Access** (every connected assistant reads; writing only after the Settings switch; scopes do not gate data; reconnecting resets write to off; how to revoke), **Read DB login** (the `SELECT` grants `FINAPP_MCP_DATABASE_URL` needs, listing every table slices 1–3 read, including `mcp_client_write_grants`), **Safety limits** (no edit, delete, transfer, payment, or trade tools; dry-run default; idempotency; what `mcp_write_audit` stores; masking; no account numbers, file names, or tokens in output), **Secrets** (there is no static MCP token; never commit tokens), **Known limitations** (audience claim, workspace choice, never-entered items). |
| `docs/mcp-monthly-close-runbook.md` | new. For an agent: call `get_completeness`; read `limitations` first; list import sources with no completed import this month and accounts with `transactionCountInMonth: 0`, each with its owner; report unreviewed and unresolved counts and point to the review queue; list stale investment accounts by owner (`investments`); show manual-entry counts per owner and kind, and ask each member about items they usually have that are absent (the agent proposes, a person confirms); use `add_manual_entry` only as a dry run first, and write only after the member confirms the preview; finish with a per-member summary, "what's missing, whose is it". Examples use "Member A" / "Member B" and made-up amounts. |
| `docs/expected-sources-completeness-design.md` | new, design only. Problem: free-typed manual entries mean a missing item leaves no trace. Options: (1) category + owner + amount-range rules, (2) recurring-entry templates the member confirms each month, (3) explicit source tagging at entry time, (4) agent proposes a match, a person confirms. For each: accuracy, effort for members, schema impact, how it fails, and whether it can look more certain than it is. A recommended first step that cannot produce authoritative-looking fuzzy matches. Open questions for the owners (who defines expected sources, per-member visibility, what "late" means, irregular income). States that nothing here is implemented. |

## Checks

- [ ] Every tool name, argument, and field in the docs matches `src/features/mcp/tools.ts` on this branch (grep each name).
- [ ] `rg -n "[0-9]{6,}" docs/mcp*.md docs/expected-sources-completeness-design.md` finds no account-like numbers.
- [ ] No real member names, provider account labels, or amounts from real data.
- [ ] `npm run check:file-size` passes; markdown renders on GitHub.

## Done Means

- The three docs exist and the README links to them. The PR says this slice deploys nothing, so it has no pre-production or production check of its own; the stack's production check runs after the owner merges.
