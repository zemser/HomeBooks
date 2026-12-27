# HomeBooks UI/UX Redesign & Design System Plan

**Product.** HomeBooks is a private financial workspace for a single person or household (couple or family) tracking expenses, income, recurring items, shared settlements, and investments from CSV/XLSX account exports.

**Objective.** Modernize HomeBooks to the standard of contemporary personal-finance applications—calm neutral canvas, crisp typographic and visual hierarchy, tabular numeric readability, interactive data visualization, and trustworthy completeness/FX status cues—while establishing a shared React UI component library, Tailwind CSS v4 backed by semantic design tokens, and Next.js 16 App Router best practices.

**Scope split.** Execution is separated into two sequential tracks so visual and engineering standards land cleanly before higher-level information architecture shifts:

- **Track 1 — Design Standards, Shared Component Library & Visual Redesign.** Executed through stacked PRs. Establishes deterministic guardrails (`.githooks/pre-commit`, `tests/review/engineering-guardrails.test.ts`), lean `AGENTS.md` + path-scoped `.cursor/rules/*.mdc`, Tailwind v4 + semantic tokens + split `src/app/legacy/*.css` partials, `src/components/ui/` primitives, modernized App Shell and Auth screens, redesigned Home, Reports, Transactions, Investments, Recurring, Settlements, and Settings surfaces, decomposition of monolithic client components, and retirement of legacy CSS partials. Preserves existing routes, domain APIs, instant static shells, and Review workspace invariants.
- **Track 2 — Follow-Up UX & Information Architecture Refactor.** Scoped to execute after Track 1 lands. Introduces cross-domain Home surfaces (investments snapshot, recurring completeness cues, guided Monthly Close checklist), a unified global `+ Add / Import` entry point, and refined top-level navigation grouping.

## Plan Sections (Load On Demand)

- [Current-State UI & Frontend Audit](./ui-redesign/current-state-audit.md) — shared-component gap, legacy CSS audit, monolithic client files, and UX inconsistencies.
- [Design System, Approved Stack & Invariants](./ui-redesign/design-system.md) — semantic color tokens, dark-mode readiness, typography, charts, motion, approved packages, and non-negotiable Next.js 16 & domain invariants.
- [Shared UI Component Library Specification](./ui-redesign/component-library.md) — complete `src/components/ui/` primitive inventory and contracts.
- [Track 1 Stacked PR Roadmap & Track 2 Follow-Up](./ui-redesign/roadmap.md) — slice-by-slice PR deliverables and exit criteria.
- [Track 1 Completion Plan](./ui-redesign/track-1-completion.md) — decision to finish Track 1 on top of #188 and merge the stack once at the end, the nine remaining PRs (verification + shell CSS + seed, Reports, Import, History, Review extract, Review restyle, Investments, Recurring, Settlements + Settings + final legacy removal), and how browser checks run locally.
- [Track 2 Plan](./ui-redesign/track-2-plan.md) — four stacked slices (Home investments + recurring cues, navigation grouping, global `+ Add / Import`, Monthly Close checklist), shared invariants, verification, and open owner questions.

## Verification & Quality Gates

Every implementation PR must pass these checks before merge:

```bash
npx eslint <changed files> # and npm run lint once pre-existing expenses-page-client/settings-page-client issues are cleared
npx tsc --noEmit
npm run build
npm run test:review
```

### Targeted Browser, Accessibility & Instant-Shell Suites

- **WCAG 2.1 AA automated audit (`tests/e2e/accessibility.spec.ts`):** zero `serious` or `critical` `axe-core` violations across `/transactions`, `/transactions/review`, `/transactions/all`, `/more`, `/recurring`, `/reports?view=year` (extend to `/` and `/investments` as surfaces land).
- **Next.js 16 instant static shells (`npm run test:instant` / `tests/instant/app-navigation.spec.ts`):** validates every `*-shell` renders before `*-content` on initial load and client transitions.
- **Feature E2E suites:**
  - Reports: `tests/e2e/report-drilldown.spec.ts`, `tests/e2e/report-export.spec.ts`
  - Transactions: `tests/e2e/review-workflow.spec.ts`, `tests/e2e/transactions-header.spec.ts`, `tests/e2e/transactions-navigation.spec.ts`, `tests/e2e/category-surfaces.spec.ts`, `tests/e2e/date-pickers.spec.ts`
  - Secondary surfaces: `tests/e2e/investment-update-sheet.spec.ts`

### Manual & Visual Acceptance Checklist (Per Surface PR)

- Desktop (`1280px+`), tablet/review-boundary (`960px` and `961px`, plus `1024px` sidebar collapse), and mobile (`390x844`) viewports verified with zero unintended horizontal overflow.
- Solo (1-member) and multi-member (2+ members) workspace states checked for dynamic column scaling and calm empty states.
- Hebrew / mixed-direction merchant strings render cleanly with `Heebo` fallback and isolated LTR numeric alignment.
- `prefers-reduced-motion: reduce` and `prefers-reduced-transparency: reduce` verified on animated transitions and fixed mobile bars.
