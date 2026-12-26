# Track 2 Plan — UX & Information Architecture

Part of [HomeBooks UI/UX Redesign Plan](../2026-12-04-ui-redesign.md). Builds on Track 1 (#180–#199, merged to `master` at `aeaf27d`) and replaces the four-line [Track 2 follow-up](./roadmap.md#track-2-follow-up-roadmap-ux--information-architecture-refactor) in the roadmap.

## Decision

Ship Track 2 as four stacked PRs. Every slice composes the existing `src/components/ui/` primitives and adds no new visual system. Track 2 changes what Home and the app shell show, and where. It does not change domain math, routes, or API contracts, except for the two deep-link query params in slice 3.

## Slices

| # | Slice | Branch | Base branch | Plan |
| --- | --- | --- | --- | --- |
| 1 | Investments snapshot + recurring cue on Home | `cursor/ui-t2-home-cues` | `cursor/ui-track2-plan` | [01](./track-2/01-home-investments-recurring.md) |
| 2 | Navigation grouping | `cursor/ui-t2-nav-grouping` | `cursor/ui-t2-home-cues` | [02](./track-2/02-navigation-grouping.md) |
| 3 | Global `+ Add / Import` | `cursor/ui-t2-global-add` | `cursor/ui-t2-nav-grouping` | [03](./track-2/03-global-add-import.md) |
| 4 | Monthly Close checklist on Home | `cursor/ui-t2-monthly-close` | `cursor/ui-t2-global-add` | [04](./track-2/04-monthly-close-checklist.md) |

### Why This Order (Differs From The Roadmap)

The roadmap lists `+ Add / Import` second and navigation third. This plan swaps them:

- **Navigation before `+ Add`.** The `+ Add` trigger sits in the shell chrome (sidebar header and mobile header). Slice 2 rewrites the sidebar sections, the More page, and the nav assertions in `tests/e2e/transactions-navigation.spec.ts`. Placing the trigger after that means the chrome and its tests change once each, not twice.
- **Home cues first.** Home `page.tsx` is 18,336 bytes, so any addition goes over the 20,000-byte limit. Slice 1 extracts its sections first. That work, plus slice 1's read-only recurring status loader, is what slice 4 builds on.
- **Checklist last.** Its step 3 ("Confirm recurring") reuses slice 1's recurring status. Its step 1 can link to the same import target as slice 3.

## Shared Invariants

These apply to every slice, on top of the Track 1 [rules for every slice](./track-1-completion.md#rules-for-every-slice) and the [repository contracts](./design-system.md#repository-contracts).

- **Instant static shells (`cacheComponents`, `partialPrefetching`).** `src/app/(app)/layout.tsx` and every `*-shell` stay synchronous and request-data-free. Anything that depends on the workspace (member count, snapshot age, recurring status) streams inside its own `<Suspense>`, following the `ReviewQueueBadge` pattern (`getRequestShellSnapshot`, `React.cache` per request). Reading "today" in a server component needs `await io()` from `next/cache` first (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/io.md`). Keep the existing `home-shell` / `home-content` split; new Home sections get their own boundary and test ID, so one slow loader never blocks the month report.
- **No writes during render.** `getRecurringPageData` materializes recurring rows before reading them. Home must not call it. Home uses only read-only loaders.
- **Client navigation.** Default `<Link>` prefetching only (`tests/review/prefetching.test.ts`). `DropdownMenuItem` passes `href` to react-aria `MenuItem` and there is no `RouterProvider`, so menu links currently do full page loads (this already affects the account menu's Settings item). Slice 3 fixes that once in the shell.
- **20,000-byte staged-file limit.** Aim for 16,000. Current sizes near the limit: `src/app/(app)/page.tsx` 18,336, `src/components/expenses/history/use-history-editors.ts` 18,730, `src/components/investments/investment-update-sheet.tsx` 17,259. Put new behavior in new small files rather than growing these.
- **Money.** Show amounts only through `MoneyAmount`. Home must not recompute totals in client floating point. Reporting already uses `big.js`. The investments domain (`buildInvestmentPortfolioSummary`) works in JS `number`; Home reuses that same server function so its figures match `/investments` exactly. Converting investments to `big.js` is out of scope (see open questions).
- **Household flexibility.** Every slice is checked in a solo workspace (fresh `FINAPP_AUTH_MODE=dev`) and in a 2-member workspace (after `node scripts/seed-local-household.mjs`, which adds a partner). Solo hides member-only UI calmly and never shows an empty settlement prompt.
- **Trust cues.** Partial-month, `describePendingFx`, and stale-snapshot (> `INVESTMENT_ACCOUNT_STALE_AFTER_DAYS` = 45) states use `StatusBanner` or `Badge` with text, never color alone.
- **Accessibility.** No serious or critical `axe` violations. Menus and disclosures work by keyboard, focus is visible, and Home has one `<h1>` with ordered headings. Touch targets are at least 40px. `prefers-reduced-motion` and `prefers-reduced-transparency` are respected.
- **Test IDs.** Keep every existing `data-testid` (`app-shell`, `*-shell`, `*-content`, `transactions-import-*`) and the `.app-mobile-nav`, `.app-mobile-header`, `.app-sidebar-footer`, and `.app-main-scroll` contracts. New IDs are listed per slice.

## How Each Slice Is Verified

Gates and toolchain are the same as Track 1 ([local toolchain](./track-1-completion.md#local-toolchain), [commands](./track-1-completion.md#commands-each-slice-runs)):

```bash
export PATH=/Users/izzyz/private/finApp-worktrees/.tools/node-x64/bin:$PATH
arch -x86_64 node node_modules/.bin/eslint <changed files>
arch -x86_64 node node_modules/.bin/tsc --noEmit
arch -x86_64 npm run build
arch -x86_64 npm run test:review
arch -x86_64 npm run check:file-size
arch -x86_64 node node_modules/.bin/playwright test tests/e2e/accessibility.spec.ts <slice specs>
arch -x86_64 npm run test:instant
```

**Done means (every slice):** the builder opened each changed surface at 390×844 and 1280 px (plus 1024/1025 for shell changes), in solo and 2-member workspaces, with Hebrew merchant or account names and `prefers-reduced-motion: reduce`. There is no unintended horizontal overflow. The PR body lists each command with pass/skip/fail counts. A spec skipped for missing data counts as not verified.

## Open Questions For The Owner

1. **Merge strategy.** Stack all four and merge once at the end (as in Track 1), or merge each slice to `master` as it passes? This plan assumes stacking.
2. **Solo Settlements.** Hide it from the desktop sidebar for solo workspaces but keep it on `/more` and reachable by URL (proposed), or hide it everywhere?
3. **Mobile Investments.** Keep exactly four bottom-nav destinations, with Investments on `/more` and on the Home card (proposed), or make Investments a fifth tab?
4. **"Confirm recurring".** No per-month confirmation is stored. This plan derives step 3 from "every active rule has its row for the month and none awaits FX". Is that enough, or should a stored "month closed" marker be added later (new table and API, outside Track 2)?
5. **Recurring rows missing for the current month.** Should Home offer a button that runs the existing `POST /api/recurring/generate` for the selected month (proposed, explicit user action), or only link to `/recurring`?
6. **Investments math.** Accept `number` for Home's portfolio figures (matching `/investments`), or schedule a separate `big.js` conversion of `src/features/investments/holdings-table.ts`?
