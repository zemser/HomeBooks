# Period Bills Plan

- **Status:** Draft for owner review. No code yet.
- **Decision date:** 2026-12-29 (owner, in chat).
- **Source brief:** `homebooks-period-bills-handoff.md` (owner's Downloads folder, not in repo).

## Goal

A bill that covers several months, or is paid after the month it covers, counts in the months it covers. The user does one action in Review instead of skipping the charge and typing manual split entries. Month close shows which expected bills are still not covered, without blocking a month for a bill that is simply paid later.

## Evidence

- Split storage already exists: `expense_allocations` (`report_month`, `allocated_amount`, `allocation_method`, coverage dates), edited through `updateTransactionAllocation` and `/api/transaction-allocations`. The "Adjusted period" mode reads it, and the dashboard already defaults to it (`src/features/reporting/monthly-report.ts`).
- Home, the Reports default, `compare_months`, `list_report_items` and export count by payment date. A split is invisible on those views unless the user switches Reports to "Adjusted period".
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
- Splitting is a Review action. Equal split is the default. Custom amounts stay available.
- No cadence setting. Every recurring rule stays monthly. A bill that covers two months is one charge split over two monthly coverages.
- Linking a charge to a rule ("Pays: [rule]") requires the charge to be reportable. A skipped charge is first set to a normal classification, then split and linked. The split is the only thing that counts it, so the manual entries are no longer needed.
- Double coverage (a linked charge and a manual entry covering the same month) shows a warning. It is never added silently.

## Non-Goals

- Automatic allocation or automatic linking.
- Every-two-months or quarterly cadence settings.
- Notifications for a single missed bill. The checklist is the signal.
- Locking closed months or restating them automatically.
- Migrating existing manual split entries. They stay as history. Converting them is a manual follow-up after PR 4.
- Agent (MCP) write verbs for splits or links.

## Slices

Each slice is one PR. Each builds on the previous branch (stack). Two decisions below (PR 3 and the shape of PR 4) are open for the owner.

### PR 1: One Meaning Of Month For Money Totals

No schema change.

- Default `allocated_period` for totals in: `normalizeReportingModeInput` (`src/features/reporting/month-completeness.ts`), the Home call (`src/features/home/service.ts`), the MCP default (`src/features/mcp/reports.ts`), the export default (`src/features/reporting/export.ts`), and the "top categories" link from Home (`src/components/home/home-top-categories.tsx`).
- Rename the mode labels in `src/features/reporting/presentation.ts` and `report-toolbar.tsx`, so the default reads as the normal view.
- Line items in allocated mode use the allocation id and the first day of the month (`src/features/reporting/report-records.ts`). `list_report_items` must keep the source record id and the real source date (`sourceRecordId`, `sourceDate`) so MCP callers can trace a row back to its transaction.
- Refunds: split charges are already protected from refund linking (`src/features/currency/refunds.ts`). Keep that, and check the copy.
- Pending FX notices stay grouped by transaction date (`pendingFxByMonth`, `src/features/reporting/monthly-report.ts`), and the notice says so. Otherwise a notice can point at a different month than the money it affects.
- Completeness and month close stay on transaction dates. Add one line of copy saying a split bill shows in its service months.
- **Data parity check before the default changes.** For months with no splits, payment-date and allocated totals must match. The projection (`expense_events`) has been repaired before, so this check runs against production data with the owner's go, using the existing repair route for comparison. A unit test cannot show this.

Tests: default mode for Home, Reports, export and MCP; an unsplit charge counts in its payment month; a split charge counts in each covered month and the covered amounts add up to the original; `list_report_items` keeps the source id and date.

### PR 2: "Spread Over Months" In Review

- In `review-transaction-details.tsx`, replace the collapsed section with a visible control: "Counts in: **This month** / **Spread over months**". Choosing spread shows month pickers and a live preview ("₪433 × 2"). Equal split is the default; "Edit amounts" switches to custom amounts.
- One server call saves the category and the split together, so a failed second step cannot leave half a save. Reuse the existing allocation core for the validation.
- Batch mode does not offer the split (one panel, one save; `isBatching` rules from `.cursor/rules/review-workspace.mdc`).
- Reuse the existing allocation badge (`src/components/expenses/history/allocation-badge.tsx`) in Review and History. No new label.
- The server already checks split totals exactly, with BigInt micros (`src/features/expenses/allocation-core.ts`). The client preview still uses floats (`allocation-editor.tsx`). Use the same micro-amount helper for the preview.
- Undo: verify first. For a charge that was never classified, undo deletes the classification, and the event resync removes its allocations (`src/features/expenses/classifications.ts`, `src/features/reporting/expense-events.ts`). Extend the undo snapshot (`classification_decision_batches`, `src/db/tables/ledger.ts`) only if a re-classified charge can lose a previous split. Report which case applies in the PR.

Tests: `tests/e2e/review-workflow.spec.ts` for the new control; a split saved in one call; undo for a charge that was previously classified; custom totals must equal the amount exactly.

### PR 3: Remember A Merchant's Split

**Owner decision pending.** The owner approved this slice on 2026-12-29. The fresh reviewer recommends cutting it, because the requirement does not ask for it and it changes how imports auto-classify. Keep it or cut it after the owner decides.

If kept:

- After a merchant's split is confirmed, its next charge gets an "Accept suggestion" card: "Last time this was spread over 2 months. Spread Sep–Oct?". Accepting it fills the form; saving still needs a tap.
- Source: the normalized merchant key (`normalizeMerchantRuleValue`, `src/features/expenses/suggestions.ts`), with the same "at least 2 decisions and 75% agreement" rule as merchant history.
- Merchants with split history are excluded from silent auto-classification at import (`canAutoApplyMerchantRule` in `src/features/expenses/merchant-rules.ts`, applied in `src/features/imports/persistence.ts`), so they reach Review.

Tests: a suggestion appears after two confirmed splits; none after one; import does not auto-apply a split merchant; titles with different noise only match on the exact normalized key.

### PR 4: Paid-Later Bills And Coverage

**Owner decision pending.** Two shapes are on the table:

- **A (current plan):** new columns `expense_events.covers_recurring_rule_id`, `manual_recurring_expenses.coverage_source` (`manual_entry` or `linked_charge`) and `manual_recurring_expenses.payment_lag_months` (default 2).
- **B (reviewer's simpler shape):** one column, `expense_events.covers_recurring_rule_id`. A rule marked "paid later" uses the existing month-close skip (`subject_type = 'recurring_rule'`, `src/db/tables/month-close.ts`, `skipMonthExpectation` in `src/features/month-close/actions.ts`) relabelled as "Paid later". A linked split for that month turns it into "covered". No lag setting: the month becomes "not covered" only when the user chooses, or when the month is checked after the lag the owner sets once for the app.

Shape A is what the owner described in chat (the lag is the "some months later" part of the user's idea). Shape B needs the owner's agreement that a rule-level lag is not needed.

Under either shape, a paid-later bill needs a monthly recurring rule (gas has none today; electricity has none). Creating that rule is an existing flow.

Coverage for a `linked_charge` rule and month `M`:

- **Covered:** a linked event has an `expense_allocations` row for `M`.
- **Paid later:** no coverage yet, and `M` is within the lag.
- **Not covered:** no coverage and `M` is past the lag.

`deriveRecurringMonthStatus` (`src/features/home/recurring-status.ts`) gains `covered`, `paid_later` and `not_covered`. `paid_later` does not block "complete". `not_covered` does, for the current month. A closed month with a `paid_later` line shows: "Doesn't include Gas yet (paid later)".

Review: "Pays: [rule]" appears next to the split control, only for reportable charges. The rule picker lists paid-later rules only.

Double coverage: if a linked charge covers `M` and a manual entry exists for `M`, the month shows a warning naming both sources. Neither is removed.

Migration (shape A): next free number after `0027`, with the Drizzle journal and snapshot. Existing RLS on both tables applies. No new table, so no new `finapp_mcp_read` grant; confirm the read login can select the new column.

MCP: `get_completeness` returns covered and paid-later lines. Update `docs/mcp.md`.

Tests: pure tests for coverage (covered, paid later, not covered, double coverage); month-close tests that a paid-later line does not block completion; a regression test that existing rules behave exactly as before.

## Review Outcome (fresh reviewer, 2026-12-29)

The reviewer's verdict was "simplify." Applied to this plan:

- Corrected: the dashboard already defaults to allocated mode; server split validation is already exact, so only the client preview needs the helper.
- Added to PR 1: export, Home's top-categories link, line-item ids and dates, the pending FX grouping, and a data parity check before the default changes.
- Trimmed in PR 2: reuse the existing badge, one server call for category and split, undo only if a previous split can be lost.
- Open for the owner: PR 3 (keep or cut) and PR 4 (shape A or B).

## Verification

Per `AGENTS.md`, before each PR is marked ready: `npx eslint <changed files>`, `npx tsc --noEmit`, `npm run build`, `npm run test:review`, `npm run check:file-size`. UI slices also run `tests/e2e/review-workflow.spec.ts` and `tests/e2e/accessibility.spec.ts`. The plan PR changes only docs, so it needs no build.

Local builds need the Intel Node recipe in the coordinating-work notes for this project. CI is the default once its PR merges.

## Open Questions For The Owner

1. Mode label: "Service month" for the default view and "By payment date" for the secondary view. Confirm the wording.
2. PR 3: keep, or cut as the reviewer suggests?
3. PR 4: shape A (lag setting, new coverage column) or shape B (existing skip relabelled, no lag)?
4. Should a skipped charge stay visible in History as "Linked to Gas" after reclassification?
5. Retiring the current gas, electricity and macabbi manual entries: keep as history, or convert after PR 4 as a separate, reviewed step?
