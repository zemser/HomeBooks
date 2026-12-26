# Slice 2 — Navigation Grouping

Part of [Track 2 Plan](../track-2-plan.md). Ordered before the global `+ Add` slice; see [why this order](../track-2-plan.md#why-this-order-differs-from-the-roadmap).

- **Branch:** `cursor/ui-t2-nav-grouping`
- **Base branch:** `cursor/ui-t2-home-cues`

## Goal

| Desktop sidebar section | Items | Today |
| --- | --- | --- |
| Overview | Home, Transactions (review badge), Reports | Same |
| Wealth | Investments (Beta) | Under "Manage" |
| Household | Recurring, Settlements (2+ active members only) | Under "Manage" |
| Account chrome (`.app-sidebar-footer`) | Settings, via the account control | Settings is both a "Manage" item and in the account control |

The section names "Wealth" and "Household" are proposals for the owner to confirm.

The mobile bottom nav keeps exactly four links: Home, Transactions, Reports, More ([open question 3](../track-2-plan.md#open-questions-for-the-owner)). `/more` mirrors the desktop grouping in three sections: "Wealth" (Investments), "Household" (Recurring, Settlements), and "Workspace" (Settings).

## Files To Change

| File | Size | Change |
| --- | --- | --- |
| `src/components/app-shell/nav.ts` | 2,913 B | Split `moreItems` into `wealthItems`, `householdItems`, and `workspaceItems`. Add `visibility?: "multi-member"` to `AppNavItem` (Settlements). `desktopSections` = Overview, Wealth, Household. Export `moreDestinationSections` for `/more`. Keep every item in `titleItems` and in the More item's `activePaths`, so the mobile header title and the active More tab still work on `/settings` and `/settlements`. |
| `src/components/app-shell/app-shell-client.tsx` | 8,267 B | Render `visibility: "multi-member"` items through a new `multiMemberNav` slot (`ReactNode`), placed last in its section so streaming it in never shifts the items above. |
| `src/components/app-shell/multi-member-nav-gate.tsx` | new | Async server component: reads `activeMemberCount` from `getRequestShellSnapshot()` and renders its children only when it is `>= 2`. |
| `src/features/home/service.ts`, `types.ts` | — | Add `activeMemberCount` to `AppShellSnapshot` (`getAppShellSnapshot`, one count query in the same per-request cached snapshot as `reviewQueueCount`). |
| `src/app/(app)/layout.tsx` | 1,458 B | Pass `multiMemberNav={<Suspense fallback={null}><MultiMemberNavGate>…</MultiMemberNavGate></Suspense>}`, like `reviewBadge`. `createAppNavigation()` stays synchronous with no arguments. |
| `src/app/(app)/more/page.tsx` | 2,612 B | Render the three sections, each with a `<h2>` and its own `<nav aria-label>`. Settlements always appears here (static page, no member lookup), with the description "Split shared expenses once someone joins your household" for everyone. |

## Why Settlements Uses A Streamed Slot

The navigation model is built synchronously in the static shell. Member count is request-time data. Reading it in `layout.tsx` would make the whole shell dynamic and break `tests/instant/app-navigation.spec.ts`. A `<Suspense fallback={null}>` slot keeps the shell static: the sidebar ships without Settlements, and the link streams in for 2+ members. Solo users can still reach `/settlements` from `/more` or by URL, where the page's existing solo guidance applies.

## Settings In Account Chrome

`AccountControl` already links to Settings in both modes: `AccountSettingsLink` (`aria-label="{name}, Settings"`) in dev and when sign-out is unavailable, and `AccountMenu` with its "Settings" item in Supabase mode. This slice only removes the duplicate sidebar item. Its active state stays on the account control (`settingsActive` styling already exists). On mobile, the header account control and the `/more` "Workspace" section both reach Settings.

## Tests To Update

- `tests/e2e/transactions-navigation.spec.ts` ("desktop navigation exposes…"): assert the section headings "Overview", "Wealth", and "Household" instead of "Manage". Read `activeMemberCount` from `/api/workspace-members`, then expect 6 sidebar links for 2+ members and 5 for solo, with Settlements visible only for 2+. Assert no sidebar `Settings` link. The existing account-control Settings assertion stays.
- `tests/review/transactions-information-architecture.test.ts`: keep the `attention: "review"`, `betaLabel: "Beta"`, and More `activePaths` matches. Update the forbidden-titles regex if it conflicts with the new section titles.
- `tests/instant/app-navigation.spec.ts`: no change needed. Settings, Recurring, Settlements, and Investments still start from `/more`, where all four links are always present.
- Mobile "exactly four destinations" stays as is.

## Invariants

- The `.app-sidebar-footer`, `.app-mobile-nav` (four columns, measured clearance), `.app-mobile-header`, and `.app-main-scroll` contracts are unchanged.
- `aria-current="page"` is correct for every route, including `/settings` (account control) and `/settlements` for solo (More tab active on mobile, no sidebar item on desktop).
- No layout shift above the streamed Settlements item, and no skeleton for it.

## Done Means

- Gates, `transactions-navigation.spec.ts`, `accessibility.spec.ts` (`/more`, `/settings`, `/settlements`), and `test:instant` pass with 0 skipped.
- The builder checked the sidebar at 1025 and 1280 px and `/more` at 390×844, in a solo workspace (no Settlements in the sidebar, still on `/more`) and after the seed (Settlements in the sidebar). They also checked keyboard tab order through all sections and the account control.
