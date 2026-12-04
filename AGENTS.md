<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# HomeBooks Agent Guide

Keep this file concise — it loads into every session. Put area-specific guidance in glob-scoped `.cursor/rules/*.mdc` files or on-demand docs under `docs/`, and prefer deterministic checks (hooks, lint, tests) over prose rules.

## Universal Invariants

- **Household flexibility:** Support 1-member and multi-member workspaces dynamically; never hardcode 2-member assumptions or member names.
- **Decimal-safe math:** Use `big.js` for currency and FX math; never recompute server totals/valuations in client floating-point JS.
- **Data-trust cues:** Keep partial-month notices, pending FX disclosures (`describePendingFx`), and stale investment warnings (>45 days) visible and persistent.
- **Dependencies:** Use `npm ci` and exact-pinned versions (`--save-exact`); never install `@radix-ui/*` or `@headlessui/*` (enforced by `tests/review/engineering-guardrails.test.ts`).
- **Context-sized files:** Staged agent-authored files must stay `<= 5,000` tokens (`bytes / 4`, enforced by `.githooks/pre-commit`).

## Progressive Disclosure

- Architecture & data model: `docs/general-design.md`, `docs/architecture.md`, `docs/database-schema.md`
- UI / frontend rules: `.cursor/rules/ui-design-system.mdc`, `.cursor/rules/nextjs-app-router.mdc`, `.cursor/rules/review-workspace.mdc`

## Verification

Run before opening/updating PRs: `npx eslint <changed files>` (or `npm run lint`), `npx tsc --noEmit`, `npm run build`, `npm run test:review`. When routes or UI primitives change, also run affected Playwright specs (`tests/e2e/accessibility.spec.ts`, feature specs) and `npm run test:instant`.
