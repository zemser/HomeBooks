# Shared UI Component Library Specification (`src/components/ui/`)

Part of [HomeBooks UI/UX Redesign Plan](../2026-12-04-ui-redesign.md).

## Governing Rule

Feature components under `src/components/<feature>/` and route pages under `src/app/` **must compose primitives from `src/components/ui/`** and semantic Tailwind utility tokens. Do not invent new global presentation utility classes in `src/app/globals.css` or `src/app/legacy/*.css`.

Existing utilities in `src/components/shared/` (`modal.tsx`, `confirmation-modal.tsx`, `currency-input.tsx`, `import-source-cell.tsx`) will either migrate into `src/components/ui/` (generic primitives) or remain domain-specific helpers (`import-source-cell.tsx`, `currency-input.tsx`) rebuilt on top of `src/components/ui/` inputs. `CategoryCombobox` and `CategorySelect` will converge onto one accessible category picker API backed by `react-aria-components`.

## Primitive Inventory

| Component | File (`src/components/ui/`) | Backing / Primitives | Contract & Key Variants |
| --- | --- | --- | --- |
| `Button` / `ButtonLink` | `button.tsx` | Native `<button>` / `next/link` + CVA | Variants: `primary`, `secondary`, `ghost`, `danger`, `soft`; Sizes: `sm`, `md`, `lg`, `icon`; loading spinner state, `active:scale-[0.98]` with reduced-motion guard. |
| `Card` | `card.tsx` | Semantic `<section>`/`<div>` | Composable `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter`; variants: `default` (white + hairline border), `subtle` (`--bg-subtle`), `interactive`. |
| `KpiCard` | `kpi-card.tsx` | Composes `Card` + `MoneyAmount` | Explicit visual tiers: `tier="primary"` (hero financial totals) vs `tier="secondary"` (supporting breakdowns/counts); optional delta pill, semantic tone, icon, subtitle, and clickable link/drilldown wrapper. |
| `MoneyAmount` | `money-amount.tsx` | `<span>` + formatting helpers | Enforces `tabular-nums lining-nums`; `tone`: `neutral` (default for routine expenses), `positive`, `negative`, `muted`, `auto`; supports signed display, compact currency styling, and `dir="ltr"` numeric isolation inside RTL/Hebrew contexts. |
| `Badge` | `badge.tsx` | `<span>` + CVA | Semantic tones: `neutral`, `brand`, `positive`, `warning`, `negative`; optional leading icon or status dot; `sm`/`md` sizes. |
| `StatusBanner` | `status-banner.tsx` | `<div role="status"\|"alert">` | Persistent inline trust callouts (`info`, `positive`, `warning`, `negative`) with Lucide icon, title/message, and optional right-aligned action link/button. |
| `PageHeader` | `page-header.tsx` | `<header>` | Unified top-of-page structure: optional eyebrow/breadcrumb, `<h1>` title, muted description, right-aligned controls/actions slot, and optional bottom workflow tabs slot. |
| `Tabs` | `tabs.tsx` | `react-aria-components` `Tabs` / link-tab variant | Replaces ad-hoc tab strips across Transactions, Investments, and Settings with one underline/pill tab primitive supporting both client state and route `<Link>` tabs. |
| `SegmentedControl` | `segmented-control.tsx` | Radio group / `<nav>` link-segmented | Single pill-track toggle for compact view/mode switches (`Month / Year`, `Payment date / Adjusted period`, scope filters). |
| `MonthStepper` | `month-stepper.tsx` | Composes `MonthPicker` + `lucide-react` | Unified instant month selector (`<` Previous, clickable Month label opening `MonthPicker` popover, `>` Next, optional "All months" toggle) replacing the 3 separate implementations including Home's `<form method="GET">`. |
| `Field`, `Input`, `Textarea`, `Select`, `Checkbox`, `Switch` | `field.tsx`, `input.tsx`, `select.tsx`, `checkbox.tsx` | `react-aria-components` / semantic labels | Consistent label, required indicator, helper text, error message (`aria-describedby`), focus ring, and `40px` comfortable touch height. |
| `DataTable` | `data-table.tsx` | Semantic `<table>` wrappers | Composable `DataTable`, `DataTableHeader`, `DataTableRow`, `DataTableHead`, `DataTableCell`; right-aligned numeric column utility, sticky header option, horizontal scroll container, and mobile card fallback hook. |
| `EmptyState` | `empty-state.tsx` | Composes `Card` / centered stack | Lucide icon in subtle badge, concise title, explanatory description, and primary/secondary CTA buttons. |
| `Skeleton` | `skeleton.tsx` | CSS pulse (`motion-safe`) | `Skeleton`, `SkeletonText`, `SkeletonKpiGrid`, `SkeletonTable`, `SkeletonChart` matching real route card dimensions to eliminate Suspense CLS. |
| `Dropzone` | `dropzone.tsx` | Accessible file input + drag/drop region | Unified CSV/XLSX upload surface shared by bank statement Import and Investment snapshot Update Sheet. |
| `Modal` / `Sheet` | `modal.tsx`, `sheet.tsx` | `react-aria-components` `ModalOverlay`, `Modal`, `Dialog` | Centered dialog (`sm`/`md`/`lg`) and slide-over `Sheet` (right drawer on desktop, bottom sheet on mobile) with focus trap, Escape dismiss, and non-sticky footer layout. |
| `ConfirmationModal` | `confirmation-modal.tsx` | Composes `Modal` + `Button` | Standardized destructive/confirm dialog (replaces `src/components/shared/confirmation-modal.tsx`). |
| `DropdownMenu` | `dropdown-menu.tsx` | `react-aria-components` `MenuTrigger`, `Popover`, `Menu`, `MenuItem` | Replaces ad-hoc popovers in Account control (`account-control.tsx`) and Report Download menu (`report-toolbar.tsx`). |
| `Tooltip` | `tooltip.tsx` | `react-aria-components` `TooltipTrigger`, `Tooltip` | Accessible hover/focus explanations for FX rate provenance, adjusted-period notes, and truncated metadata. |
