# Slice 7 — Phase 5 Settlements + Settings

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-settlements-settings`
- **Base branch:** `cursor/ui-recurring`

## Settlements

**Files:** `src/components/shared-settlements/shared-settlements-page-client.tsx` (586 lines, 19,420 bytes, just under the limit) and `src/app/(app)/settlements/page.tsx`.

| New file (`src/components/shared-settlements/`) | Content | Source |
| --- | --- | --- |
| `settlement-drafts.ts` | `buildDrafts`, `defaultEqualParticipants`, `settlementPayload` | lines 27–144 |
| `settlement-editor.tsx` | `SettlementEditor`: `Field`, `Select`, `Checkbox`, `MoneyAmount` | 145–323 |
| `settlement-sections.tsx` | "Needs split setup", "Settled expenses outside tracking", "Tracked shared expenses" as `Card` + `DataTable` | ~427–586 |

**Solo workspace:** a 1-member workspace renders a calm explanatory `EmptyState`, not an incomplete-setup warning.

## Settings

**Files:** `src/components/settings/settings-page-client.tsx` (983 lines, 34,030 bytes), `src/components/settings/oauth-grants-card.tsx`, and `src/app/(app)/settings/page.tsx`.

| New file (`src/components/settings/`) | Content | Source |
| --- | --- | --- |
| `settings-drafts.ts` | `buildNameDrafts`, `buildRoleDrafts`, `buildCategoryDrafts`, response types | lines 14–57 |
| `workspace-currency-card.tsx` | "Workspace currency" form | ~439–494 |
| `expense-categories-card.tsx` | "Expense categories" table + "Remove category?" `ConfirmationModal` | ~495–677 |
| `shared-settlements-toggle-card.tsx` | "Optional shared settlements" `Switch` | ~678–717 |
| `incoming-invites-card.tsx` | "Invites for you" accept/decline | ~718–780 |
| `household-members-card.tsx` | "Household members" names, roles, invites | ~781–983 |

**Lint warning:** line 234 calls `window.location.assign("/")` after accepting an invite, so the next request resolves the new workspace context. Replace it with `router.replace("/")` + `router.refresh()`, and confirm in the browser that Home then shows the joined workspace. If cached client state still shows the old workspace, use a server action that calls `redirect("/")` instead. Do not just silence the rule.

**Shared modal:** this surface uses `@/components/shared/confirmation-modal`; switch to `ui/confirmation-modal`.

## Primitives

`PageHeader`, `Card`, `DataTable`, `MoneyAmount`, `Badge`, `Field`, `Input`, `Select`, `Checkbox`, `Switch`, `Button`, `ConfirmationModal`, `StatusBanner`, `EmptyState`, `Skeleton*`.

## Invariants

- Members, roles, invites, and settlement participants scale to N members; never hardcode two.
- Settlement amounts come from the server (`big.js`); drafts do not recompute totals in floating point.
- Removing a category still needs confirmation; currency changes keep their FX implications message.
- The `settlements-shell` / `settlements-content` and `settings-shell` / `settings-content` test ids stay; Settings still scrolls as a document.

## Done Means

- `npx eslint src/components/settings src/components/shared-settlements` reports 0 errors and 0 warnings.
- `npx playwright test tests/e2e/accessibility.spec.ts` passes with `/settlements` and `/settings` added to the route list. `npm run test:instant` passes for both routes; `npm run test:review` passes (`workspace-invites`, `split-for-settlement-db`, ...).
- The builder opened Settlements in a solo workspace (calm empty state) and a 2-member workspace (sections populated). They split one expense, added and removed a category, and accepted an invite from a second local user, then saw Home load the joined workspace. All at 390×844 and 1280 px.
