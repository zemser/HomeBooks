# Slice 1 — Investments Snapshot & Recurring Cue On Home

Part of [Track 2 Plan](../track-2-plan.md).

- **Branch:** `cursor/ui-t2-home-cues`
- **Base branch:** `cursor/ui-track2-plan`

## Goal

Home adds two compact signals below the monthly snapshot. They support the monthly budget loop and stay secondary to it:

- **Portfolio card:** total value, gain/loss, change since the previous export, "as of" date, and a stale warning when any account's snapshot is older than 45 days.
- **Recurring cue:** for the selected month, shows whether every active recurring rule has its row and whether any recurring row still awaits FX conversion.

## Commits

1. **Extract** (no markup or class change). `src/app/(app)/page.tsx` is 18,336 bytes, so move these out before adding anything:

| New file | Content | Source in `page.tsx` |
| --- | --- | --- |
| `src/components/home/home-top-categories.tsx` | "Top spending categories" card + `TOP_CATEGORY_BAR_CLASSES` | ~272–366 |
| `src/components/home/home-recent-activity.tsx` | `HomeRecentActivity` (async server component) | ~371–459 |
| `src/components/home/home-card-fallback.tsx` | `HomeCardFallback` | ~461–477 |
| `src/components/home/selected-home-month.ts` | `parseMonthParam`, `getSelectedHomeMonth` (`React.cache`), `HomePageProps` | ~60–113 |

2. **Feature.** Add the loaders, cards, and tests below. `page.tsx` should end near 10,000 bytes.

## Data Loaders (Read-Only)

Add these to `src/features/home/service.ts` (5,636 B), with their types in `src/features/home/types.ts`. Wrap both in `runWithWorkspaceDatabaseUser` like the existing loaders.

- `getWorkspaceHomeInvestmentSnapshot(context, db)`: `listInvestmentAccountHoldings`, then `buildInvestmentPortfolioSummary(accounts, null)`, so the figures match the `/investments` KPIs exactly. It also returns `staleAccountCount` from `daysSinceSnapshot(...) > INVESTMENT_ACCOUNT_STALE_AFTER_DAYS` and `accountCount`. Send only the summary fields to the client, never the holdings arrays.
- `getWorkspaceHomeRecurringStatus(context, { month }, db)`: `listRecurringEntries` + `listGeneratedManualEntries({ startMonth: month, endMonth: month })`. Both are plain selects. It returns:
  - `expectedRuleCount`: active rules with a version covering `month` (`effectiveStartMonth <= month` and `effectiveEndMonth` is null or `>= month`)
  - `missingRuleTitles`: expected rules with no generated row for the month, matched by `sourceId`
  - `pendingFxCount`: generated rows with `valuationState === "pending"`
  - `status`: `"none" | "complete" | "missing" | "pending_fx"`

  Put the status derivation in a pure function, `deriveRecurringMonthStatus` in `src/features/home/recurring-status.ts`, so it can be unit-tested without a database.

**Do not call `getRecurringPageData`.** It writes (`materializeRecurringEntriesForRange`). Rows for a new month only exist after someone opens `/recurring`, edits a rule, or calls `POST /api/recurring/generate`. Surfacing that gap is the purpose of the cue.

`daysSinceSnapshot` needs today's date. The investment loader runs inside `<Suspense>`, after `await io()` (`next/cache`).

## UI

- **Placement:** a two-column row (`sm:grid-cols-2`, stacked on mobile) between `home-content` and Recent Activity. Each card has its own `<Suspense>` with `HomeCardFallback`, so neither one blocks the month report.
- **`src/components/home/home-portfolio-card.tsx`** (`data-testid="home-portfolio-card"`): `Card` with "Portfolio" title and an "Open investments" ghost `ButtonLink` to `/investments`. Inside: a `tier="secondary"` `KpiCard` with total value, plus gain/loss and change-since-previous as `MoneyAmount tone="auto" signDisplay="exceptZero"`. The subtitle shows "as of {date}" (single date) or "latest export per account". If `staleAccountCount > 0`, show a warning `StatusBanner` ("1 account hasn't been updated in over 45 days") whose action links to `/investments?view=accounts`. With no accounts, show a `plain` `EmptyState`: "No investment snapshot yet", linking to `/investments`. The card is not month-scoped, so do not put the selected month label on it.
- **`src/components/home/home-recurring-cue.tsx`** (`data-testid="home-recurring-cue"`): a compact `Card` with title "Recurring in {month}" and a status `Badge`:
  - `none`: muted "No recurring rules", plus a link to `/recurring`
  - `complete`: positive "{n} rules added"
  - `missing`: warning "{n} not yet added", listing up to three `missingRuleTitles` (`dir="auto"`), plus "Open recurring". Whether to add a generate button is [open question 5](../track-2-plan.md#open-questions-for-the-owner).
  - `pending_fx`: warning "{n} awaiting currency conversion"
- **Copy:** text always carries the meaning, never color alone. The Home page keeps one `<h1>` (`PageHeader`). Card titles are `h3` under the existing `h2` structure.

## Tests

- `tests/review/home-recurring-status.test.ts`: `deriveRecurringMonthStatus` covers no rules, an inactive rule, a version ending before the month, a version starting after the month, a missing row, a pending-FX row, and complete.
- `tests/e2e/home-cues.spec.ts`: after the seed, both cards are visible with text. The portfolio total equals the `/investments` "Portfolio" KPI text. The stale banner appears for the seeded old snapshot. A solo workspace with no investment accounts shows the empty state.
- Add a `home-portfolio-card` visibility wait to the `/` case in `tests/e2e/accessibility.spec.ts` (desktop and mobile).
- `tests/instant/app-navigation.spec.ts`: unchanged. `home-shell` still renders before `home-content`.

## Invariants

- `home-shell` stays outside every `<Suspense>`. `home-content` stays inside the month-report boundary.
- No client arithmetic on money. Figures come from the server summary.
- `describePendingFx` and partial-month banners keep their position above the KPIs.
- Owner splits are not shown on Home (solo and N-member render the same card).

## Done Means

- Gates pass. `home-cues.spec.ts` and `accessibility.spec.ts` pass with 0 skipped after the seed.
- The builder saw all four recurring states, by creating a rule for a past start month and then a new month without opening `/recurring`, and by using a foreign-currency rule for pending FX. They also saw the stale banner, and the portfolio total matched `/investments`, at 390×844 and 1280 px in solo and 2-member workspaces.
