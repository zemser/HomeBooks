# Month-Close Expectations Plan

> **For agentic workers:** each slice is built by one fresh session using superpowers:executing-plans (or subagent-driven-development) against its slice file. Steps in slice files are checklists.

**Goal:** A month reads "complete" only when every statement and monthly entry the household expects has arrived or was skipped, so users can see at a glance what is still missing.

**Architecture:** Expectations are computed on read from two small pieces of user-set state: a nullable `expected_until_month` on `financial_accounts` and a month-scoped `month_close_skips` table. No expectation rows are materialised and no "month closed" marker is stored, so changing state never needs a backfill or a reopen step. The existing Home "Monthly close" banner and `get_completeness` MCP tool show the result.

**Tech Stack:** Next.js 16 App Router, Drizzle + Postgres RLS, `big.js`, `react-aria-components` primitives in `src/components/ui/`, `tsx --test`, Playwright.

**Spec:** the owner's month-close handoff (Dec 28, 2026, not committed) and the decision below.

## Decision

Agreed with the owner on 2026-12-28.

Users found it hard to tell whether a month is fully synced. Today completeness checks only the data that is present (reviewed, FX resolved, attributed), so a month with no card imports can read "complete". We add what is absent:

1. **Expected card accounts.** Every imported card account (`financial_accounts`) is expected each month from the month of its first transaction. The user sees one switch per card, "Expect this card every month". Turning it off stores the current month in `expected_until_month`; months up to and including it still expect the card, later months do not. Turning it on clears the value. No Active/Paused/Ended states, no cadence (monthly only), no date picker.
2. **Received** means the account has at least one transaction dated in that month. Otherwise the line is **Waiting** until it is imported or **Skipped**. In the current month it reads **Due this month** and blocks the month like a waiting line (the month stays in progress and the banner counts it as "due this month") until a transaction arrives or the card is **Skipped**. In a future month the line reads **Upcoming**, with no Skip and no "this month" wording, and does not block.
3. **Skip** is month-scoped, one tap, undoable, recorded with who skipped. Any active workspace member can skip or switch a card.
4. **Variable-amount recurring rules.** A recurring rule can be marked "Amount varies". It is not auto-generated; its checklist line asks to enter that month's amount or skip.
5. A month is complete only when no line is Waiting, in the UI and in `get_completeness`.

Out of scope: agent edit verbs (`skip_expected`, `fill_expected`) and any proposal inbox, postponed for a later discussion; notifications (agents chase through MCP); quarterly or annual cadence; fuzzy matching on manual entry titles; household-specific names, banks, or amounts.

## Slices

Stacked. Each slice is one PR based on the previous slice's branch. Agents do not merge. Slices 1 and 2 must merge together: slice 1 alone makes months incomplete with no in-app way to resolve them.

| # | Slice | Branch | Base branch | Plan |
| --- | --- | --- | --- | --- |
| 0 | This plan | `cursor/month-close-plan` | `master` | this file |
| 1 | Expected accounts and truthful completeness | `cursor/month-close-expected-accounts` | `cursor/month-close-plan` | [01](./01-expected-accounts.md) |
| 2 | Checklist lines: skip, undo, card switch | `cursor/month-close-checklist` | `cursor/month-close-expected-accounts` | [02](./02-checklist-ui.md) |
| 3 | Variable-amount recurring rules | `cursor/month-close-variable-recurring` | `cursor/month-close-checklist` | [03](./03-variable-recurring.md) |

Slice 1 adds migration `0026`; slice 3 adds `0027`. On 2026-12-28 the latest on `master` is `0025_mcp_client_write_grants.sql`; recheck before pushing.

## Shared Invariants

- **Read `AGENTS.md` first.** Next.js 16 differs from training data; read the relevant guide in `node_modules/next/dist/docs/` before touching routes or route handlers.
- **One source of truth.** A single pure function builds a month's expectation lines; Home, Reports, year view, and `get_completeness` all call it. No second copy of the rules.
- **Deterministic.** Expectations come only from stored state and transaction dates. No inference writes state.
- **Household flexibility.** Works for 1-member and multi-member workspaces; owner names come from members, never hardcoded.
- **Trust cues stay.** Pending FX disclosure, partial-month notice, and stale investment warnings remain visible.
- **No secrets out.** Account labels in MCP output go through `maskDigitRuns`.
- **Size limits.** Staged files stay within `npm run check:file-size`; split components rather than grow `page.tsx`.

## UI/UX Rules For Slices 2 And 3

From `.cursor/rules/ui-design-system.mdc` and the ui-ux-pro-max guidance:

- Status is text plus badge, never colour alone: Waiting = warning, Received and Skipped = neutral, complete month = positive.
- One `role="status"` sentence per banner announces changes ("December: 2 statements waiting"), never a bare number.
- Each line names its next action (Import, Enter amount, Skip). "Stop expecting" lives in the row's overflow menu (`dropdown-menu` primitive) to keep the visible actions to one or two.
- Pointer targets at least 24×24 CSS px, 44 px on touch layouts; keyboard operable; focus stays on the row after Skip.
- Skip and Stop expecting need no dialog: the row itself shows the new state with Undo or Expect again. Toasts are used only for errors.
- Steps stay collapsed by default when the month is complete; respect reduced motion.

## How Each Slice Is Verified

Same toolchain as earlier tracks (project notes, local toolchain):

```bash
export PATH=/Users/izzyz/private/finApp-worktrees/.tools/node-x64/bin:$PATH
arch -x86_64 node node_modules/.bin/eslint <changed files>
arch -x86_64 node node_modules/.bin/tsc --noEmit
arch -x86_64 npm run build
arch -x86_64 npm run test:review
arch -x86_64 npm run check:file-size
```

UI slices also run `tests/e2e/home-monthly-close.spec.ts`, `tests/e2e/accessibility.spec.ts`, and `npm run test:instant`. Pre-existing failures are listed by name in the PR body.

**Review:** one fresh Bugbot reviewer per PR with simplicity in its custom instructions; one more only if the fix commit changes app code.

**Pre-production check:** local build against the local Postgres with seeded data covering a 1-member and a 2-member workspace: a month with a card that has no transactions reads Waiting; skip makes it complete; switching the card off stops later months only.

**Release prerequisite:** MCP database logins are configured by hand (`docs/mcp.md`). Before the merge, the owner grants `SELECT` on `month_close_skips` to the login behind `FINAPP_MCP_DATABASE_URL`, or `get_completeness` fails after migration `0026`.

**Production check (after the owner merges):** `get_completeness` for the last three months through the owner's MCP client reports waiting accounts truthfully; Home shows the same.

## Simpler-Design Review (2026-12-28)

A fresh reviewer argued for a simpler design. Applied: skip is one tap with no reason field, dialog, or toast; "Stop expecting" has no confirmation; one API route for skip and switch; no "last import" per card (imports are tracked per source, not per card); current-month lines were first proposed as non-blocking, but they now block the month as "due this month" (future months list cards as upcoming and do not block); slice 3 reuses `deriveRecurringMonthStatus` and amount overrides instead of a new expectation builder, MCP field, or `/recurring` table change; route name fixed to `[recurringEntryId]`; MCP read grant moved from the migration to a documented manual step. Kept with reasons: slices 1 and 2 stay separate PRs for review size but merge together; the dormant-card backfill uses a 6-month cutoff, not 2–3 months, so a card that recently stopped importing still shows as waiting.

## Open Questions For The Owner

None blocking. The one-time backfill stops expecting cards with no transactions for over 6 months; say if you prefer a different cutoff or no backfill.
