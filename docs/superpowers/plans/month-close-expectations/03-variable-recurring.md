# Slice 3 — Variable-Amount Recurring Rules

Part of [Month-Close Expectations Plan](./plan.md). Depends on slice 2's skip action and checklist lines.

- **Branch:** `cursor/month-close-variable-recurring`
- **Base branch:** `cursor/month-close-checklist`

## Goal

Salary, utilities, and other monthly items whose amount changes wait each month until someone enters the amount or skips the month. Nothing is posted with a guessed amount.

## Rules

- `manual_recurring_expenses.amount_varies boolean not null default false`. Existing rules keep today's behaviour.
- `materializeRecurringEntriesForRange` does not generate rows for `amount_varies` rules and does not delete their existing `recurring_generated` rows (today it deletes stale generated rows).
- Because no row is generated, `deriveRecurringMonthStatus` already reports such a rule as missing for a covered month. Add a `skippedRuleIds` input so a skipped rule counts as settled. No new expectation builder.
- Entering an amount creates that month's `recurring_generated` row with the rule's attribution, category, and currency and `event_date` = first of `M`, through the same creation and expense-event sync path the materialiser uses, and records an `amount` row in `manual_entry_overrides`. The override keeps the entered amount if the rule is later switched back to fixed, because the materialiser already honours amount overrides. Deleting the rule deletes its entries, as today. Amounts use `big.js`; non-workspace currencies follow the rule's `normalization_mode` like generated entries.
- Consistency with fixed rules: a finished month with any missing or waiting recurring rule (fixed or variable) is `in_progress`, not only a headline warning. The current month keeps today's `upcoming` behaviour.
- MCP keeps `recurring.missingRuleCount`; no new MCP field.

## UX

- Recurring rule editor: a `Switch` "Amount varies each month" with helper text "You'll enter the amount each month from Home. Nothing is added automatically."
- Home checklist, recurring step: one line per missing rule. Variable rule: "Salary · Member 1 — Waiting  [Enter amount] [Skip]". Enter amount opens a small popover with a money input (`dir="ltr"`, tabular digits) pre-filled with the last set amount, and Save. Skip and Undo behave as in slice 2. Fixed missing rules keep today's "Open recurring" link.

## Files To Change

| File | Change |
| --- | --- |
| `src/db/migrations/0027_recurring_amount_varies.sql` (+ meta) | Add the column. |
| `src/db/schema.ts` | Add the column. |
| `src/features/recurring/service.ts` | Materialiser exclusion; `recordVariableRecurringAmount(context, { recurringEntryId, month, amount }, db)`; rule create and update accept `amountVaries`. |
| `src/features/home/recurring-status.ts` | `skippedRuleIds` input; expose missing rules with id, title, owner, and `amountVaries`. |
| `src/features/reporting/monthly-report.ts` | Missing recurring in a finished month → `in_progress`. |
| `src/app/api/recurring/[recurringEntryId]/amounts/route.ts` | new. `POST { month, amount }`. |
| `src/components/recurring/recurring-rule-fields.tsx` | The switch. |
| `src/components/home/month-close-recurring-line.tsx` | new client line, same patterns as the account line. |

## Tests

- [ ] `deriveRecurringMonthStatus`: variable rule with no entry → missing; with entry → complete; skipped → settled.
- [ ] Materialiser: a variable rule generates nothing; its entered row survives a re-run and a switch back to fixed keeps the entered amount.
- [ ] `recordVariableRecurringAmount` rejects amount ≤ 0, more than 2 decimals, a month outside the rule's versions, and a second entry for the same month.
- [ ] Completeness: a finished month with a missing recurring rule → `in_progress`.
- [ ] e2e: mark a rule variable; Home shows Waiting; enter an amount → settled and it appears in the month's report; skip another month → complete.

## Done Means

- Gates, e2e, and accessibility pass as in slice 2; the builder saw it working locally, with screenshots in the PR.
