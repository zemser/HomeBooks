# Slice 2 — Checklist Lines: Skip, Undo, Card Switch

Part of [Month-Close Expectations Plan](./plan.md). Depends on slice 1's `getAccountExpectations`, `month_close_skips`, and `expected_until_month`.

- **Branch:** `cursor/month-close-checklist`
- **Base branch:** `cursor/month-close-expected-accounts`

## Goal

From the Home "Monthly close" banner the user sees each expected card as its own line and resolves a waiting one without leaving the page: import it, skip it for this month, or stop expecting the card.

## UX

Inside the existing import step of `MonthlyCloseChecklist` (still collapsed by default when the month is complete):

```
Statements                                          2 of 3 received
  Card A · Member 1   Received · 34 transactions
  Card B · Member 2   Waiting · last transaction 5 Sep      [Skip]
  Card C · Member 1   Skipped · no transactions this month  [Undo]  [⋯]
  Not expected after Nov 2026: Card D · Member 2            [Expect again]
```

- Member names are omitted in a 1-member workspace. Current-month lines read "Due this month" in warning tone, block the month, and offer Skip like waiting lines. Future-month lines read "Upcoming · Expected once <month> begins" in neutral tone, do not block, and offer no Skip.
- **Skip** is one tap, no dialog. The row switches to "Skipped · Undo" and focus stays on the row (the Undo button).
- **⋯** menu (`dropdown-menu` primitive) is hidden while a line is waiting or due (Skip is the one action) and appears on received, skipped, and upcoming lines. It has one item, "Stop expecting this card". No confirmation dialog: the action is reversible, and the row immediately reads "Expected through December 2026 · Expect again".
- Cards stopped before the selected month appear once in a muted "Not expected" line with **Expect again**, so no separate settings page is needed.
- The banner's `role="status"` sentence updates after each action. Failures show an error toast and roll the row back.
- Follow the plan's UI/UX rules; no new colours or utility classes.

## Files To Change

| File | Change |
| --- | --- |
| `src/features/month-close/actions.ts` | new. `skipMonthExpectation(context, { month, subjectType, subjectId }, db)` and `unskipMonthExpectation(...)`: check only that the subject belongs to the workspace; idempotent. `setAccountExpected(context, { accountId, expected, today }, db)`: `false` sets `expected_until_month` to the current workspace-local month, `true` clears it. |
| `src/app/api/month-close/route.ts` | new. `POST` skip, `DELETE` unskip, `PATCH` account expected; zod-validated; same session and workspace resolution as `src/app/api/manual-entries/route.ts`. |
| `src/features/home/monthly-close.ts` | Import step carries `accountLines` and `notExpectedAccounts` from slice 1. |
| `src/components/home/monthly-close-checklist.tsx` | Render the statements group under the import step. |
| `src/components/home/month-close-account-line.tsx` | new client component: one line with its actions, optimistic state, `router.refresh()` after success. |
| `src/app/(app)/page.tsx` | Pass the lines; keep the file thin. |

## Tests

- [ ] `tests/review/month-close-actions.test.ts`: skip rejects a subject from another workspace; repeat skip and unskip of a missing row are no-ops; stop sets the current month; expect again clears.
- [ ] Route: invalid bodies → 400; a foreign account id → 404.
- [ ] Extend `tests/e2e/home-monthly-close.spec.ts`: waiting card shows Waiting; Skip → Skipped and month badge updates; Undo → Waiting in a past month and → Due in the current month, with focus back on Skip; Stop expecting → the card is listed in the current month and under "Not expected" in the next; Expect again restores it.
- [ ] `tests/e2e/accessibility.spec.ts` on Home at 390×844 and 1280 px, with the menu open.

## Done Means

- Gates pass; the specs above pass or pre-existing failures are named.
- The builder ran it locally in a 1-member and a 2-member workspace and saw each action working, with screenshots in the PR.
