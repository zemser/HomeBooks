# Period Bills Plan

- **Status:** Draft for owner review. No code yet.
- **Decision date:** 2026-12-29 (owner, in chat).
- **Source brief:** `homebooks-period-bills-handoff.md` (owner's Downloads folder, not in repo).

## Goal

A bill that covers several months, or is paid after the month it covers, counts in the months it covers. The user does one action in Review instead of skipping the charge and typing manual split entries. Month close shows which expected bills are still not covered, without blocking a month for a bill that is simply paid later.

## Evidence

- Split storage already exists: `expense_allocations` (`report_month`, `allocated_amount`, `allocation_method`, coverage dates), edited through `updateTransactionAllocation` and `/api/transaction-allocations`. Only the "Adjusted period" view reads it.
- Home, `compare_months`, `list_report_items` and the Reports default all count by payment date. A split is invisible unless the user switches Reports to "Adjusted period".
- The Review split control is a collapsed "Report month allocation" section. It asks for a "Reporting mode" first and stays locked until a category is saved.
- Electricity, gas and macabbi were handled by skipping the card charge and typing manual entries. In production, September has 3 excluded transactions and October has 6. The skipped charges are not visible through the read tools.
- Arnona (₪899.40, Sep 22) was categorised as normal Housing spending and is counted once in September.
- Merchant titles are noisy: processor prefixes (`TST*`, `SQ *`) and BIT transfers that show the app instead of the payee.

## Principles

1. **Deterministic, user-controlled state.** The app suggests. A user tap writes the split or the link. Nothing is linked or split silently.
2. **One meaning of month for money.** Totals count service months by default. Payment date remains a secondary view.
3. **Completeness stays on arrival.** "Did the statement arrive?" keeps using transaction dates. Only paid-later rules change how close treats a bill.
4. **General, not household-specific.** No bill names, merchants or fixed cadences in code. A bill is monthly; its charge is split over the months it covers.
5. **Reuse existing concepts.** `expense_allocations` for splits, merchant history for suggestions, monthly recurring rules and the month-close checklist for coverage.

## Decisions

- Money totals (Home, Reports, year view, export, `compare_months`, `list_report_items`) use `allocated_period` by default. "Payment date" stays as a secondary view with a clear name.
- Completeness and month close keep using transaction dates, except for the paid-later rule state below.
- Splitting is a Review action. Equal split is the default. Custom amounts stay available. Totals are checked with `big.js`.
- No cadence setting. Every recurring rule stays monthly. A bill that covers two months is one charge split over two monthly coverages.
- A recurring rule has a `coverage_source`:
  - `manual_entry` (current behaviour): the month's amount is typed in, and that creates the month's entry.
  - `linked_charge` (new): the month is covered when a linked, split charge covers it. No entry is created.
- A rule may have `payment_lag_months` (default 2, editable on the rule, not learned). A paid-later month only becomes "not covered" after that lag passes.
- Linking a charge to a rule ("Pays: [rule]") requires the charge to be reportable. A skipped charge is first set to a normal classification, then split and linked. The split is the only thing that counts it, so the manual entries are no longer needed.
- Double coverage (a linked charge and a manual entry covering the same month) shows a warning. It is never added silently.
- Undo covers the split and the link, not only the category. Today the decision batch snapshot does not include allocations.

## Non-Goals

- Automatic allocation or automatic linking.
- Every-two-months or quarterly cadence settings.
- Notifications for a single missed bill. The checklist is the signal.
- Locking closed months or restating them automatically.
- Migrating existing manual split entries. They stay as history. Converting them is a manual follow-up after PR 4.
- Agent (MCP) write verbs for splits or links.

## Slices

Each slice is one PR. Each builds on the previous branch (stack).

### PR 1: One Meaning Of Month For Money Totals

No schema change.

- Default `allocated_period` for totals: `normalizeReportingModeInput` (`src/features/reporting/month-completeness.ts`), the Home call (`src/features/home/service.ts`), the MCP default (`src/features/mcp/reports.ts`), and the dashboard default (`src/features/reporting/monthly-report.ts`).
- Rename the mode labels in `src/features/reporting/presentation.ts` and `report-toolbar.tsx` so the default reads as the normal view.
- Verify that every reportable event has one `expense_allocations` row. If not, the repair path (`repairExpenseEventProjections`) backfills it. Add a test for this.
- Completeness, pending FX and month close stay on transaction dates. Add one line of copy saying a split bill shows in its service months.

Tests: the default mode for Home, Reports and MCP; an unsplit charge counts in its payment month; a split charge counts in each covered month and the totals add up to the original amount.

### PR 2: "Spread Over Months" In Review

- In `review-transaction-details.tsx`, replace the collapsed section with a visible control: "Counts in: **This month** / **Spread over months**". Choosing spread shows month pickers and a live preview ("₪433 × 2"). Equal split is the default; "Edit amounts" switches to custom amounts.
- One "Save and next" saves the category and the split together, through the existing APIs.
- Batch mode does not offer the split (one panel, one save; `isBatching` rules from `.cursor/rules/review-workspace.mdc`).
- Show a "Spread · Sep–Oct" label in Review and History rows.
- Extend the undo snapshot (`classification_decision_batches`, `src/db/tables/ledger.ts`) to include allocations, and make undo restore them.
- Replace the float check in `allocation-editor.tsx` (`Number(...)`) with `big.js` in the allocation core.

Tests: `tests/e2e/review-workflow.spec.ts` for the new control; undo restores the previous split; the custom total must equal the amount exactly.

### PR 3: Remember A Merchant's Split

- After a merchant's split is confirmed, its next charge gets an "Accept suggestion" card: "Last time this was spread over 2 months. Spread Sep–Oct?". Accepting it fills the form; saving still needs a tap.
- Source: the normalized merchant key the app already uses (`normalizeMerchantRuleValue`, `src/features/expenses/suggestions.ts`), with the same "at least 2 decisions and 75% agreement" rule as merchant history.
- Merchants with split history are excluded from silent auto-classification at import (`canAutoApplyMerchantRule`, `src/features/expenses/merchant-rules.ts`, and `src/features/imports/persistence.ts`), so they reach Review.

Tests: suggestion appears after two confirmed splits; no suggestion for a single split; import does not auto-apply a split merchant; a merchant with different titles only matches on the exact normalized key.

### PR 4: Paid-Later Bills And Coverage

Migration `0028_period_bill_coverage.sql` (next free number after `0027`, with the Drizzle journal and snapshot):

- `manual_recurring_expenses`: `coverage_source` text, check in (`manual_entry`, `linked_charge`), default `manual_entry`; `payment_lag_months` integer, check `>= 0`, default 2.
- `expense_events`: `covers_recurring_rule_id` uuid, nullable, references `manual_recurring_expenses(id)` on delete set null. Check in the service that the rule and event belong to the same workspace (add a composite key only if the schema already uses one).
- Existing RLS on both tables applies. No new table, so no new `finapp_mcp_read` grant. Confirm the read login can already select the new column.

Coverage, for a `linked_charge` rule and month `M`:

- Covered: a linked event has a `expense_allocations` row for `M`.
- Paid later: no coverage yet, and `M` is within `payment_lag_months` of today.
- Not covered: no coverage and `M` is past the lag.

`deriveRecurringMonthStatus` (`src/features/home/recurring-status.ts`) gains `covered`, `paid_later` and `not_covered`. `paid_later` does not block "complete". `not_covered` does, for the current month. Each closed month that has a `paid_later` line shows a note: "Doesn't include Gas yet (paid later)".

Review: "Pays: [rule]" appears next to the split control, only for reportable charges. The rule picker lists `linked_charge` rules only.

Rule editor: a choice between "I enter it each month" and "A bill pays it later", with the lag field.

Double coverage: if a linked charge covers `M` and a manual entry exists for `M`, the month shows a warning with both sources. Neither is removed.

MCP: `get_completeness` returns covered and paid-later lines. Update `docs/mcp.md`.

Tests: pure tests for the coverage function (covered, paid later, not covered, double coverage); month-close tests that a paid-later line does not block completion; a regression test that `manual_entry` rules behave exactly as before.

## Verification

Per `AGENTS.md`, before each PR is marked ready: `npx eslint <changed files>`, `npx tsc --noEmit`, `npm run build`, `npm run test:review`, `npm run check:file-size`. UI slices also run `tests/e2e/review-workflow.spec.ts` and `tests/e2e/accessibility.spec.ts`. The plan PR changes only docs, so it needs no build.

Local builds need the Intel Node recipe in `projects/homebooks.md` (coordinating-work notes). CI is the default once its PR merges.

## Open Questions For The Owner

1. Mode label: "Service month" for the default view and "By payment date" for the secondary view. Confirm the wording.
2. Default `payment_lag_months` of 2. Confirm, or start at 0 for the first rule.
3. Should a skipped charge stay visible in History as "Linked to Gas" after reclassification, or only appear in the rule's coverage?
4. Retiring the current gas, electricity and macabbi manual entries: keep them as history, or convert them after PR 4 (a separate, reviewed step)?
