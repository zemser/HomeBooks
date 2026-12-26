# Slice 7 — Settlements + Settings + Final Legacy Removal

Part of [Track 1 Completion Plan](../track-1-completion.md). Last slice of the stack; the owner merges the whole stack after it.

- **Branch:** `cursor/ui-settlements-settings`
- **Base branch:** `cursor/ui-recurring`

## Settlements

**Files:** `src/components/shared-settlements/shared-settlements-page-client.tsx` (586 lines, 19,420 bytes, just under the limit; added class strings will push it over, so expect to split) and `src/app/(app)/settlements/page.tsx`.

| Extraction candidate (`src/components/shared-settlements/`, in order) | Content | Source |
| --- | --- | --- |
| `settlement-sections.tsx` | "Needs split setup", "Settled expenses outside tracking", "Tracked shared expenses" as `Card` + `DataTable` | ~427–586 |
| `settlement-editor.tsx` | `SettlementEditor`: `Field`, `Select`, `Checkbox`, `MoneyAmount` | 145–323 |
| `settlement-drafts.ts` | `buildDrafts`, `defaultEqualParticipants`, `settlementPayload` | 27–144 |

**Solo workspace:** a 1-member workspace renders a calm explanatory `EmptyState`, not an incomplete-setup warning.

## Settings

**Files:** `src/components/settings/settings-page-client.tsx` (983 lines, 34,030 bytes, over the limit, so it must be split), `src/components/settings/oauth-grants-card.tsx`, and `src/app/(app)/settings/page.tsx`.

| Extraction candidate (`src/components/settings/`, in order) | Content | Source |
| --- | --- | --- |
| `household-members-card.tsx` | "Household members" names, roles, invites | ~781–983 |
| `expense-categories-card.tsx` | "Expense categories" table + "Remove category?" `ConfirmationModal` | ~495–677 |
| `incoming-invites-card.tsx` | "Invites for you" accept/decline | ~718–780 |
| `workspace-currency-card.tsx` | "Workspace currency" form | ~439–494 |
| `shared-settlements-toggle-card.tsx` | "Optional shared settlements" `Switch` | ~678–717 |
| `settings-drafts.ts` | `buildNameDrafts`, `buildRoleDrafts`, `buildCategoryDrafts`, response types | 14–57 |

Stop extracting once each file is under 20,000 bytes. Extract and restyle are two commits per file.

**Lint warning:** line 234 calls `window.location.assign("/")` after accepting an invite, so the next request resolves the new workspace context. Replace it with `router.replace("/")` + `router.refresh()`, and confirm in the browser that Home then shows the joined workspace. If cached client state still shows the old workspace, use a server action that calls `redirect("/")` instead. Do not just silence the rule.

**Shared modal:** this surface uses `@/components/shared/confirmation-modal`; switch to `ui/confirmation-modal`.

## Final Legacy Removal

Earlier slices delete the rules they orphan, so only the remainder is left here:

- `src/app/globals.css`: remove the `@import "./legacy/*.css" layer(legacy)` lines and `legacy` from the `@layer` order on line 1. Move any base rule that still matters (UA heading and list resets) into `@layer base` using tokens. Then delete `src/app/legacy/`.
- Before deleting, list every class selector left in the partials and confirm with `rg` that it has no use in `src/`. Anything still used moves to Tailwind or `@layer base`, or stays as an unstyled hook class with a reason in the PR body.
- **Delete** `src/components/shared/modal.tsx`, `src/components/shared/confirmation-modal.tsx`, `src/components/workspaces/category-combobox.tsx`, and `category-select.tsx`. Confirm first with `rg -n "shared/(modal|confirmation-modal)|category-(combobox|select)" src` (no output).
- `.cursor/rules/ui-design-system.mdc` and `.cursor/rules/review-workspace.mdc`: drop the legacy-CSS references and globs.
- `tests/review/engineering-guardrails.test.ts`: add guards that `src/app/legacy/` does not exist and nothing imports `@/components/shared/modal`, `shared/confirmation-modal`, `category-combobox`, or `category-select`.

## Primitives

`PageHeader`, `Card`, `DataTable`, `MoneyAmount`, `Badge`, `Field`, `Input`, `Select`, `Checkbox`, `Switch`, `Button`, `ConfirmationModal`, `StatusBanner`, `EmptyState`, `Skeleton*`.

## Invariants

- Members, roles, invites, and settlement participants scale to N members; never hardcode two.
- Settlement amounts come from the server (`big.js`); drafts do not recompute totals in floating point.
- Removing a category still needs confirmation; currency changes keep their FX implications message.
- The `settlements-shell` / `settlements-content` and `settings-shell` / `settings-content` test ids stay; Settings still scrolls as a document.
- Every Review invariant in `docs/review-workspace-spec.md` (breakpoint, overflow, board lock, `.app-mobile-nav` clearance), the reduced-motion and reduced-transparency fallbacks, and fonts and tokens survive the legacy removal.

## Done Means

- `npm run lint` reports 0 errors and 0 warnings repo-wide; `npx tsc --noEmit`, `npm run build`, `npm run test:review` (including the new guardrails, `workspace-invites`, `split-for-settlement-db`), and `npm run check:file-size` pass.
- `ls src/app/legacy` fails; `rg -n legacy src/app/globals.css` prints nothing.
- `npm run test:e2e` (every spec in `tests/e2e/`), `npm run test:calendar`, and `npm run test:instant` pass with 0 data-dependent skips. `accessibility.spec.ts` includes `/settlements` and `/settings`.
- The builder opened Settlements in a solo workspace (calm empty state) and a 2-member workspace (sections populated). They split one expense, added and removed a category, and accepted an invite from a second local user, then saw Home load the joined workspace. All at 390×844 and 1280 px.
- The builder captured screenshots of every route under `src/app/(app)/` plus `/sign-in`, at 390×844, 960, 961, 1024, and 1280 px, before and after the legacy removal, and saw no regressions; any intended difference is listed in the PR body.
