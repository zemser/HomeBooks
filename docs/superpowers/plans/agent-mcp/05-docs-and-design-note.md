# Slice 5 — Docs, Agent Runbook, Expected-Sources Design Note

Part of [Agent-Friendly MCP Plan](./plan.md). Depends on the tool names and fields from slices 1–4.

- **Branch:** `cursor/mcp-docs`
- **Base branch:** `cursor/mcp-manual-entry-write`

## Goal

A person can set up and secure HomeBooks MCP from the docs alone, an agent can run a monthly close from the runbook, and the owners have a design note for expected-sources completeness. Docs only: this slice changes no code, so the pre-production and production checks are skipped for it.

## Files To Change

| File | Change |
| --- | --- |
| `README.md` | Rewrite the MCP section as a short overview linking to `docs/mcp.md`. |
| `docs/mcp.md` | new. Sections: **Tools** (table: name, capability, what it returns, key args), **Setup** (Supabase dashboard: enable OAuth 2.1 Server, set the authorization path to `/oauth/consent`, dynamic client registration on or off and its trade-off per Supabase's guidance; HomeBooks env vars `FINAPP_AUTH_MODE=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, optional `FINAPP_MCP_DATABASE_URL` and `FINAPP_MCP_DATABASE_CA`; adding the server URL in Cursor, Codex, Claude), **Access** (read for every connected assistant, write only after the Settings switch, why scopes do not gate data, how to revoke), **Read DB login** (the `SELECT` grants `FINAPP_MCP_DATABASE_URL` needs, listing every table slices 1–4 read, including `mcp_client_write_grants` and `mcp_write_audit`), **Safety limits** (no edit/delete/transfer/payment/trade tools; dry-run default; idempotency; audit table and what it stores; masking; no account numbers, file names, or tokens in output), **Secrets** (no tokens in env files or commits; there is no static MCP token anymore), **Known limitations** (audience claim, workspace choice, never-entered items). |
| `docs/mcp-monthly-close-runbook.md` | new. For an agent, step by step: call `get_completeness` for the month; read `limitations` first; list import sources with no completed import this month and accounts with `transactionCountInMonth: 0`, each with its owner; list unreviewed and unresolved counts and point to the review queue; list stale investment accounts by owner; list manual-entry groups per owner and kind, and ask each member about items they usually have that are absent (the agent proposes, a person confirms); offer `add_manual_entry` only as a dry run first, and write only after the member confirms the preview; end with a summary per member: "what's missing, whose is it". Examples use placeholder members ("Member A", "Member B") and made-up amounts. |
| `docs/expected-sources-completeness-design.md` | new, design only (no schema, no code). Problem: free-typed manual entries mean a missing item leaves no trace. Options with trade-offs: (1) category + owner + amount-range rules, (2) recurring-entry templates the member confirms each month, (3) explicit source tagging when an entry is made, (4) agent proposes a match, a person confirms. For each: accuracy, effort for members, schema impact, how it fails, and whether it can look more certain than it is. A recommendation for a first step that cannot produce authoritative-looking fuzzy matches. Open questions for the owners (who defines expected sources, per-member visibility, what "late" means, how to handle irregular income). States that nothing here is implemented. |

## Checks

- [ ] Every tool name, argument, and field in the docs matches `src/features/mcp/tools.ts` on this branch (grep each name).
- [ ] `rg -n "[0-9]{6,}" docs/mcp*.md docs/expected-sources-completeness-design.md` finds no account-like numbers.
- [ ] No real member names, providers' account labels, or amounts from real data.
- [ ] `npm run check:file-size` passes; markdown renders on GitHub.

## Done Means

- The three docs exist and the README links to them. The PR says stages 8–10 (pre-production check, release, production check) are skipped because this slice deploys nothing.
- After this slice, the owner has one stack (#plan → slice 5) to merge; the production check from [the plan](./plan.md#how-each-slice-is-verified) runs after that merge.
