# Slice 8 — Legacy CSS Retirement

Part of [Track 1 Completion Plan](../track-1-completion.md).

- **Branch:** `cursor/ui-legacy-css-retirement`
- **Base branch:** `cursor/ui-settlements-settings`

## Files To Change

- **Delete** all 8 partials in `src/app/legacy/` (98,158 bytes total at plan time; earlier slices should already have removed most rules).
- `src/app/globals.css`: remove the eight `@import "./legacy/*.css" layer(legacy)` lines (3–10) and `legacy` from the `@layer` order on line 1. Move the base rules that still matter (UA heading and list resets, `01-base-and-shell.css` line 44) into `@layer base` using tokens.
- **Shell rules still in legacy:** `.app-shell`, `.app-main-scroll`, `.page-shell`, and `.app-mobile-nav*` live in `06-errors-reports-and-responsive.css` (lines ~258–740) and `07-pickers-and-investments.css` (line 3). Move what is still needed into Tailwind classes in `src/components/app-shell/app-shell-client.tsx` and keep the class names as hooks: the Review board lock and `review-workflow.spec.ts` measure them.
- **Delete** `src/components/shared/modal.tsx` and `src/components/shared/confirmation-modal.tsx`. Confirm with `rg -n "shared/(modal|confirmation-modal)" src` (no output).
- **Delete** `src/components/workspaces/category-combobox.tsx` and `category-select.tsx` once `rg -n "category-(combobox|select)" src` shows no imports; slices 3, 4, and 6 move their consumers to `CategoryPicker`.
- `.cursor/rules/ui-design-system.mdc` and `.cursor/rules/review-workspace.mdc`: drop the legacy-CSS references and globs.
- `tests/review/engineering-guardrails.test.ts`: add guards that `src/app/legacy/` does not exist and nothing imports `@/components/shared/modal`.

## Orphan-Class Check

Before deleting, list every class selector left in `src/app/legacy/*.css` and confirm it has no `className` use in `src/`. Anything still used must move to Tailwind in this slice, or be kept as an unstyled hook class with a reason in the PR body. Save the before/after screenshots below.

## Primitives

No new primitives. If this slice needs one, an earlier slice missed it: add it, then note which slice missed it.

## Invariants

- Every Review invariant in `docs/review-workspace-spec.md` (breakpoint, overflow, board lock, `.app-mobile-nav` clearance).
- Reduced-motion and reduced-transparency fallbacks on the mobile header and bottom nav.
- Fonts (`Plus Jakarta Sans` + `Heebo`) and tokens unchanged.

## Done Means

- `ls src/app/legacy` fails; `rg -n legacy src/app/globals.css` prints nothing; the shared modal files are gone.
- `npm run lint` reports 0 errors and 0 warnings repo-wide; `npx tsc --noEmit`, `npm run build`, `npm run test:review`, and `npm run check:file-size` pass.
- `npm run test:e2e` (every spec in `tests/e2e/`), `npm run test:calendar`, and `npm run test:instant` pass with no data-dependent skips.
- The builder captured screenshots of every route under `src/app/(app)/` plus `/sign-in`, at 390×844, 960, 961, 1024, and 1280 px, before and after the deletion. They compared them and saw no regressions; any intended difference is listed in the PR body.
