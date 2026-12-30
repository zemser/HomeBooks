# Period Bills Plan

- **Status:** Approved by owner 2026-12-29. PR 3 cut. PR 4 deferred (owner, 2026-12-29): ship PR 1 and PR 2 first, use them for a month or two, then add PR 4 only if bills still go missing silently. Build in order with a report after each PR.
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
5. **Reuse existing concepts.** `expense_allocations` for splits, the month-close skip for paid-later lines, and the month-close checklist for coverage.

## Decisions

- Money totals (Home, Reports, year view, export, `compare_months`, `list_report_items`) use `allocated_period` by default. "Payment date" stays as a secondary view with a clear name.
- Completeness and month close keep using transaction dates, except for the paid-later rule state below.
- Splitting is a Review action. Equal split is the default. Custom amounts stay available.
- No cadence setting. Every recurring rule stays monthly. A bill that covers two months is one charge split over two monthly coverages.
- Linking a charge to a rule ("Pays: [rule]") requires the charge to be reportable. A skipped charge is first set to a normal classification, then split and linked. The split is the only thing that counts it, so the manual entries are no longer needed.
- Double coverage (a linked charge and a manual entry covering the same month) shows a warning. It is never added silently.
- No merchant memory and no auto-suggestion of splits (PR 3 cut by owner, 2026-12-29). Revisit after real use.
- No lag setting (shape B, owner, 2026-12-29). A paid-later month stays "paid later" until a linked split covers it, and it does not block closing.

## Non-Goals

- Automatic allocation or automatic linking.
- Merchant memory or split suggestions.
- Every-two-months or quarterly cadence settings.
- A per-rule payment lag.
- Notifications for a single missed bill. The checklist is the signal.
- Locking closed months or restating them automatically.
- Migrating existing manual split entries. They stay as history. Converting them is a manual follow-up after PR 4.
- Agent (MCP) write verbs for splits or links.

## Slices

Each slice is one PR. Each builds on the previous branch (stack). Order: PR 1, then PR 2. PR 3 is cut. PR 4 is deferred until real use decides it.

### PR 1: One Meaning Of Month For Money Totals

No schema change.

- Default `allocated_period` for totals in: `normalizeReportingModeInput` (`src/features/reporting/month-completeness.ts`), the Home call (`src/features/home/service.ts`), the MCP default (`src/features/mcp/reports.ts`), the export default (`src/features/reporting/export.ts`), and the "top categories" link from Home (`src/components/home/home-top-categories.tsx`).
- Rename the mode labels in `src/features/reporting/presentation.ts` and `report-toolbar.tsx`, so the default reads as the normal view.
- Line items in allocated mode use the allocation id and the first day of the month (`src/features/reporting/report-records.ts`). `list_report_items` must keep the source record id and the real source date (`sourceRecordId`, `sourceDate`) so MCP callers can trace a row back to its transaction.
- Refunds: split charges are already protected from refund linking (`src/features/currency/refunds.ts`). Keep that, and check the copy.
- Pending FX notices stay grouped by transaction date (`pendingFxByMonth`, `src/features/reporting/monthly-report.ts`), and the notice says so. Otherwise a notice can point at a different month than the money it affects.
- Completeness and month close stay on transaction dates. Add one line of copy saying a split bill shows in its service months.
- **Data parity check before the default changes.** For months with no splits, payment-date and allocated totals must match. This check runs against production data and needs the owner's go; it is not part of the automated build.

Tests: default mode for Home, Reports, export and MCP; an unsplit charge counts in its payment month; a split charge counts in each covered month and the covered amounts add up to the original; `list_report_items` keeps the source id and date.

### PR 2: "Spread Over Months" In Review

- In `review-transaction-details.tsx`, replace the collapsed section with a visible control: "Counts in: **This month** / **Spread over months**". Choosing spread shows month pickers and a live preview ("₪433 × 2"). Equal split is the default; "Edit amounts" switches to custom amounts.
- One server call saves the category and the split together, so a failed second step cannot leave half a save. Reuse the existing allocation core for the validation.
- Batch mode does not offer the split (one panel, one save; `isBatching` rules from `.cursor/rules/review-workspace.mdc`).
- Reuse the existing allocation badge (`src/components/expenses/history/allocation-badge.tsx`) in Review and History. No new label.
- The server already checks split totals exactly, with BigInt micros (`src/features/expenses/allocation-core.ts`). The client preview still uses floats (`allocation-editor.tsx`). Use the same micro-amount helper for the preview.
- Undo: verify first. For a charge that was never classified, undo deletes the classification, and the event resync removes its allocations (`src/features/expenses/classifications.ts`, `src/features/reporting/expense-events.ts`). Extend the undo snapshot (`classification_decision_batches`, `src/db/tables/ledger.ts`) only if a re-classified charge can lose a previous split. Report which case applies in the PR.

Tests: `tests/e2e/review-workflow.spec.ts` for the new control; a split saved in one call; undo for a charge that was previously classified; custom totals must equal the amount exactly.

### PR 4: Paid-Later Bills And Coverage (Shape B) - DEFERRED

**Not in the current build.** Owner decision (2026-12-29): ship PR 1 and PR 2, then decide from real use. Build PR 4 only if a bill goes missing silently after that period. The design below stays as the ready option.

Known gap while PR 4 is deferred: a bill that never arrives is not flagged by the checklist. Arrived bills are handled by PR 1 and PR 2.

- A monthly recurring rule can be marked **paid later**. Its month shows the existing month-close skip (`subject_type = 'recurring_rule'`, `src/db/tables/month-close.ts`, `skipMonthExpectation` in `src/features/month-close/actions.ts`), relabelled "Paid later" for these rules. It does not block "complete".
- One column: `expense_events.covers_recurring_rule_id` (uuid, nullable, references `manual_recurring_expenses(id)`, on delete set null). The service checks the rule and event belong to the same workspace.
- Coverage: a month is **covered** when a linked event has an `expense_allocations` row for that month. Covered months show the rule as covered. No lag, no new status by calendar.
- The month-close line for a paid-later rule reads "Paid later", and a closed month with such a line shows: "Doesn't include Gas yet (paid later)". The user can see which months are still uncovered at any time, but nothing auto-marks them missed.
- Review: "Pays: [rule]" appears next to the split control, only for reportable charges. The rule picker lists paid-later rules only.
- Rule editor: a choice between "I enter it each month" and "A bill pays it later".
- Double coverage: if a linked charge covers `M` and a manual entry exists for `M`, the month shows a warning naming both sources. Neither is removed.
- Migration: next free number after `0027`, with the Drizzle journal and snapshot. Existing RLS on the table applies. No new table, so no new `finapp_mcp_read` grant; confirm the read login can select the new column.
- MCP: `get_completeness` returns covered and paid-later lines. Update `docs/mcp.md`.

Tests: pure tests for coverage (covered, not covered, double coverage); month-close tests that a paid-later line does not block completion; a regression test that existing rules behave exactly as before.

## Verification

Per `AGENTS.md`, before each PR is marked ready: `npx eslint <changed files>`, `npx tsc --noEmit`, `npm run build`, `npm run test:review`, `npm run check:file-size`. UI slices also run `tests/e2e/review-workflow.spec.ts` and `tests/e2e/accessibility.spec.ts`. The plan PR changes only docs, so it needs no build.

Local builds need the Intel Node recipe in the coordinating-work notes for this project. CI is the default once its PR merges.

## Open Questions For The Owner

1. Mode label: "Service month" for the default view and "By payment date" for the secondary view. Confirm the wording at PR 1 review.
2. Should a skipped charge stay visible in History as "Linked to Gas" after reclassification?
3. Retiring the current gas, electricity and macabbi manual entries: keep as history, or convert later as a separate, reviewed step?
