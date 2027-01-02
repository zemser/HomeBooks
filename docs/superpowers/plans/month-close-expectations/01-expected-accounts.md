# Slice 1 — Expected Accounts And Truthful Completeness

Part of [Month-Close Expectations Plan](./plan.md).

- **Branch:** `cursor/month-close-expected-accounts`
- **Base branch:** `cursor/month-close-plan`

## Goal

A finished month with an expected card account that has no transactions in that month, and no skip, is never "complete" anywhere: Home, Reports, year view, or `get_completeness`.

## Rules

`financial_accounts` holds only imported card accounts (`findOrCreateFinancialAccount` always sets `credit_card`); investment accounts are a separate table and out of scope. For a workspace and month `M` (first day of month), account `A` is **expected** when:

- `firstTransactionMonth(A) <= M` (month of `min(transactions.transaction_date)` for `A`; an account with no transactions is never expected), and
- `A.expected_until_month is null or M <= A.expected_until_month`.

Each expected account gives one line:

| Status | When | Blocks "complete" |
| --- | --- | --- |
| `received` | at least one transaction for `A` with `transaction_date` in `M` | no |
| `skipped` | no transaction, and a `month_close_skips` row for (`M`, `account`, `A.id`) | no |
| `due` | no transaction, no skip, and `M` is the current month (workspace-local) | yes |
| `upcoming` | no transaction, no skip, and `M` is after the current month | no |
| `waiting` | otherwise | yes |

`transaction_date` is the purchase date the importers write, not the billing date, so a card with no purchases in a month needs a skip; UI copy says "No transactions this month". The month's `status` is `in_progress` when any line is `waiting` or `due` and the month is not `empty` (no imported transactions and no manual entries); other rules are unchanged. Skip rows whose subject no longer exists are ignored (no foreign key on `subject_id`).

**One-time backfill in the migration:** for accounts whose latest transaction is more than 6 months before the migration date, set `expected_until_month` to the month of that latest transaction. Without it every long-dead or duplicate card (account identity is source plus sheet label) would wait in every later month. Recently quiet cards stay expected so real gaps stay visible.

## Files To Change

| File | Change |
| --- | --- |
| `src/db/migrations/0026_month_close_expectations.sql` (+ `meta/` journal and snapshot per the repo's Drizzle workflow) | `alter table financial_accounts add column expected_until_month date` with a first-of-month check; the backfill above. New `month_close_skips(workspace_id uuid fk, month date check first-of-month, subject_type text check in ('account','recurring_rule'), subject_id uuid, skipped_by_user_id uuid fk users, created_at, primary key (workspace_id, month, subject_type, subject_id))`. RLS policy with `app.is_workspace_member(workspace_id)` and the guarded `finapp_app` grant (`select, insert, delete`), both copied from `0025`. |
| `src/db/schema.ts` | Add the column and `monthCloseSkips`. |
| `src/features/month-close/expectations.ts` | new. Pure `buildAccountExpectationLines({ months, currentMonth, accounts, transactionCountsByAccountMonth, skips })` implementing the rules, returning per month `{ accountId, displayName, ownerMemberId, ownerName, sourceName, status, lastTransactionDate, expectedUntilMonth }[]`. Plus `getAccountExpectations(context, months, db)`: one query for accounts with first and last transaction date, one for counts grouped by account and month, one for skips. |
| `src/features/reporting/monthly-report.ts` | `MonthCompletenessCounts` gains `waitingAccountCount`; `buildMonthCompleteness` treats `> 0` as `in_progress`. `getMonthCompleteness` and `getMonthCompletenessForMonths` call `getAccountExpectations` for their months. |
| `src/features/reporting/presentation.ts` | Progress copy and next action put waiting statements first ("2 statements waiting" → `/transactions` "Import statements"). |
| `src/features/home/monthly-close.ts` | Import step is `done` only with activity and no waiting line; its detail names waiting cards with owner (owner omitted in a 1-member workspace). Headline badge "N statements waiting" when that is why the month is not complete. |
| `src/features/mcp/completeness.ts` | Add masked `expectedAccounts: { accountId, displayName, ownerName, status, lastTransactionDate }[]`. Replace the first limitation with: "Card statements are checked against expected accounts. Manual items without a recurring rule cannot be detected; ask the responsible member." |
| `docs/mcp.md`, `docs/mcp-monthly-close-runbook.md` | Document `expectedAccounts` and the stricter `complete`. Add `month_close_skips` to the `SELECT` list for the read login. |

No skip or switch UI in this slice; slice 2 adds it and the two merge together.

## Tests

`tests/review/month-close-expectations.test.ts` (pure, no DB):

- [ ] First transaction in March: no line in February, a line in March.
- [ ] `expected_until_month = 2026-12-01`: expected in December, not in January.
- [ ] Transaction → `received`; skip and no transaction → `skipped`; neither in a past month → `waiting`; neither in the current month → `due`; neither in a future month → `upcoming`; transaction and skip → `received`.
- [ ] Account with no transactions gives no line; a skip for an unknown subject is ignored.

Extend `tests/review/month-completeness.test.ts` and `tests/review/monthly-close.test.ts`:

- [ ] Reviewed past month with one waiting account → `in_progress`, import step `current`, badge "1 statement waiting".
- [ ] Same month with the account skipped → `complete`; current month with a `due` line → `in_progress` (counted separately as `dueAccountCount`).
- [ ] Empty month stays `empty`.

Extend the MCP completeness test: `expectedAccounts` is masked; `report.status` follows the new rule.

## Done Means

- Gates pass; migration applies with `prepareLocalDatabase`; `drizzle-kit` reports no drift; the backfill touches only accounts quiet for over 6 months (checked on seeded data).
- Local DB with two cards, one without transactions last month: Home names it as waiting; `get_completeness` through `createMcpHandlers` returns `waiting`; a skip row inserted by SQL makes both complete.
- RLS: a member of workspace A cannot read workspace B's skip rows (extend the existing RLS script), or the PR says it was not verified.
