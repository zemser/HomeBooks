# Slice 4 — Monthly Close Checklist On Home

Part of [Track 2 Plan](../track-2-plan.md). Depends on slice 1's `getWorkspaceHomeRecurringStatus`.

- **Branch:** `cursor/ui-t2-monthly-close`
- **Base branch:** `cursor/ui-t2-global-add`

## Goal

Turn Home's month-completeness `StatusBanner` into a guided three-step close for the selected month. It keeps the Track 1 rule of **one primary CTA**: the current step's action is the only primary button, and the other steps link quietly.

| Step | Done when | Current-step action |
| --- | --- | --- |
| 1. Import statements | `importedTransactionCount > 0` or `manualEntryCount > 0` | "Import transactions" → `/transactions` |
| 2. Review & classify | Step 1 is done, `pendingTransactionCount === 0`, and `unresolvedAttributionCount === 0` | The existing `getMonthCompletenessNextAction` label and href (review queue or confirm people) |
| 3. Confirm recurring & review report | Step 2 is done and recurring status is `complete` or `none` | Recurring `missing` or `pending_fx`: "Open recurring" → `/recurring`. Otherwise "View monthly report" → `/reports?month=…&mode=payment_date` |

Step 3 is derived and never stored ([open question 4](../track-2-plan.md#open-questions-for-the-owner)). When all three steps are done, the checklist reads "Month ready" and its CTA is the report link, matching today's `complete` behavior.

## Files To Change

| File | Change |
| --- | --- |
| `src/features/home/monthly-close.ts` | new. Pure `buildMonthlyCloseSteps(completeness, recurringStatus, month)` returns `{ steps: [{ id, label, state: "done" \| "current" \| "upcoming", detail, href }], currentAction }`. It reuses `getMonthCompletenessNextAction` / `getMonthCompletenessProgressCopy` for step 2, so the copy stays in one place. |
| `src/components/home/monthly-close-checklist.tsx` | new, server component. Renders inside the existing completeness `StatusBanner` body: an ordered list (`<ol>`) of the steps, each with a `Badge` ("Done", "Next", "Later"), detail text, and a link. The `StatusBanner` `action` stays the single primary `ButtonLink` (`currentAction`). |
| `src/components/home/monthly-close-disclosure.tsx` | new, `"use client"`. Collapses the step list behind a `Button variant="ghost"` with `aria-expanded` / `aria-controls`. Open by default unless all steps are done. The collapse state lives in component state only, not in the URL or storage. |
| `src/app/(app)/page.tsx` | `HomeReporting` also awaits `getWorkspaceHomeRecurringStatus` (already cached per request from slice 1), then renders the checklist in place of the banner's plain progress copy. |
| `src/components/home/home-recurring-cue.tsx` | No logic change. It stays the detailed view, and the checklist step links to it with `#home-recurring-cue`. |

Every file here stays well under 20,000 bytes after slice 1's extraction.

## Accessibility & Copy

- The list is `<ol aria-label="Monthly close steps for {month}">`. Each step's state is in its text ("Done", "Next", "Later") as well as its badge, never color or icon alone.
- The disclosure button reads "Show steps" / "Hide steps", and `aria-expanded` follows its state.
- The banner tone keeps the existing `COMPLETENESS_BANNER_TONE` mapping (`empty` info, `in_progress` warning, `complete` positive). A complete month whose recurring rows are missing becomes `warning`, with title "{month} · Recurring not added".
- Reduced motion: no height animation on collapse.

## Tests

- `tests/review/monthly-close.test.ts` covers empty month, manual-only month, pending review, unresolved attribution, recurring missing, recurring pending FX, no recurring rules, and fully done. It asserts exactly one `current` step (or none when done) and that `currentAction` matches `getMonthCompletenessNextAction` for step 2.
- `tests/e2e/home-monthly-close.spec.ts`: after the seed, the checklist shows the review step as current with the review CTA. After classifying all seeded rows (reuse `review-test-helpers.ts`), step 3 becomes current. Also covers keyboard toggling of the disclosure at 390×844.
- `tests/e2e/accessibility.spec.ts` `/` (desktop and mobile) passes with the checklist expanded.
- `tests/instant/app-navigation.spec.ts` is unchanged (`home-shell` / `home-content`).

## Invariants

- One primary CTA on Home. The `describePendingFx` banner and the partial-month "Based on reviewed transactions" badge stay as they are.
- No writes. Checklist state is derived from the same request's data, with no extra database round trip beyond slice 1's cached loader.
- Month navigation (`HomeMonthStepper`) updates the checklist for the new month.

## Done Means

- Gates, `home-monthly-close.spec.ts`, `home-cues.spec.ts`, `accessibility.spec.ts`, and `test:instant` pass with 0 skipped.
- The builder walked a seeded month from step 2 through "Month ready", including a recurring-missing month (new month, `/recurring` not yet opened). They checked an empty month and a manual-only month, at 390×844 and 1280 px, in solo and 2-member workspaces.
