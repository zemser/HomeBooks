# Slice 3 — Global `+ Add / Import`

Part of [Track 2 Plan](../track-2-plan.md).

- **Branch:** `cursor/ui-t2-global-add`
- **Base branch:** `cursor/ui-t2-nav-grouping`

## Goal

One persistent entry point in the app shell for the three ways data enters HomeBooks. Each item opens an existing workflow; none adds a new form.

| Menu item | Target | Opens |
| --- | --- | --- |
| Import bank statement | `/transactions` | The existing import upload (`transactions-import-content`, "Statement file" input) |
| Update investment snapshot | `/investments?update=1` | `InvestmentUpdateSheet` with no preselected account |
| Add manual entry | `/transactions/all?add=manual` | `ManualEntrySheet` in new-entry mode |

Recurring rules stay on `/recurring` and are not in this menu unless the owner asks for them.

## Placement

- **Desktop (≥1025px):** a full-width `Button variant="primary" size="sm"` labelled "Add / Import" with a `Plus` icon, below the brand link and above the first nav section.
- **Mobile (≤1024px):** a `size="icon"` button in `.app-mobile-header`, left of the account control, with `aria-label="Add or import"`, 40px. The bottom nav keeps exactly four links and its measured height.
- Both open the same `DropdownMenu`: `placement="bottom start"` on desktop and `"bottom end"` on mobile, reusing the `AccountControlPlacementProvider` pattern. Both triggers carry `data-testid="global-add-trigger"`, and only one is visible at a time.

## Files To Change

| File | Size | Change |
| --- | --- | --- |
| `src/components/app-shell/global-add-menu.tsx` | new | `"use client"`. Static `DropdownMenu` with three `DropdownMenuItem href` items and Lucide icons (`FileSpreadsheet`, `TrendingUp`, `PenLine`). No request data, so it is safe in the static shell. |
| `src/components/app-shell/app-shell-client.tsx` | ~8.5 KB after slice 2 | Render `GlobalAddMenu` in both places. Wrap the shell in react-aria `RouterProvider` (exported by `react-aria-components`) with `navigate={router.push}` from `next/navigation`, so menu `href` items use client navigation. This also fixes the account menu's Settings item, which currently does a full page load. |
| `src/components/investments/use-open-update-from-url.ts` | new | On mount, if `update=1` is present, call `openUpdate(null, null)` once and remove the param with `window.history.replaceState`, keeping `view`. |
| `src/components/investments/investments-page-client.tsx` | 13,834 B | Call the hook. |
| `src/components/expenses/history/use-open-manual-entry-from-url.ts` | new | Read `add=manual` from `window.location.search` on mount, before the first `serializeHistoryQuery` sync drops unknown params. Then call `editors.startNewManualEntry()` and remove the param. |
| `src/components/expenses/expenses-page-client.tsx` | 2,598 B | Call the hook. Do not grow `use-history-editors.ts` (18,730 B). |

The two new query params are the only route-contract change in Track 2. Without them, the menu would have to mount the investment and manual-entry sheets globally, which would pull both feature modules into every route's client bundle.

## Accessibility & Behavior

- The trigger has a visible label on desktop and an `aria-label` on mobile, `aria-haspopup="menu"`, and `aria-expanded` (react-aria). Arrow keys, Escape, and focus return all come from `DropdownMenu`.
- Opening the sheet from the URL moves focus into the sheet (the existing `Sheet` behavior). Closing it returns focus to the page's `<h1>`, not to a trigger that is no longer on screen.
- With reduced motion, the menu and sheet open without transitions (already handled by the primitives).
- Selecting the current route's item still opens the sheet (for example `?update=1` while on `/investments`), because the hook watches `useSearchParams`, not only the first mount.

## Tests

- `tests/e2e/global-add.spec.ts`, at 1280 px and 390×844:
  - The trigger is visible and opens a menu with three items.
  - "Import bank statement" reaches the "Statement file" input.
  - "Update investment snapshot" opens the update sheet (reuse the selectors in `investment-update-sheet.spec.ts`).
  - "Add manual entry" opens the manual entry sheet, and closing it leaves `/transactions/all` without `add=`.
  - Keyboard only: Tab to the trigger, Enter, ArrowDown, Enter.
- `tests/instant/app-navigation.spec.ts`: add one case that goes from `/` to `/investments` through the menu and asserts `investments-shell` before `investments-content`, which proves `RouterProvider` client navigation.
- `tests/e2e/transactions-navigation.spec.ts`: the sidebar link count from slice 2 is unchanged, because the trigger is a `button`, not a link. Mobile stays at four links.
- `tests/review/prefetching.test.ts` keeps passing: no `router.prefetch` and no `prefetch={}`.

## Invariants

- `layout.tsx` and the shell stay static. The menu reads no workspace data.
- The `.app-mobile-nav` clearance, `.app-mobile-header` height, and `.app-sidebar-footer` are unchanged. The header still fits at 390 px with a long Hebrew page title (`truncate`).
- Existing `/investments` and `/transactions/all` behavior is unchanged when the new params are absent.

## Done Means

- Gates, `global-add.spec.ts`, `investment-update-sheet.spec.ts`, `history-manual-entries.spec.ts`, `transactions-navigation.spec.ts`, `accessibility.spec.ts`, and `test:instant` pass with 0 skipped.
- The builder used all three items from Home, Reports, and the target route itself, at 390×844 and 1280 px, in solo and 2-member workspaces. They saved one manual entry and one investment snapshot through the menu, and checked browser Back after each.
