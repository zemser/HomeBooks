export const ROW_BUTTON_CLASS =
  "-mx-2 -my-1.5 grid w-[calc(100%+1rem)] cursor-pointer gap-1.5 rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40";
export const RANK_LIST_CLASS = "grid gap-4";
export const RANK_ROW_CLASS = "flex items-baseline justify-between gap-3 text-sm tabular-nums-lining text-primary";
export const RANK_NAME_CLASS = "min-w-0 truncate font-medium";
export const SUBSECTION_CLASS = "text-xs font-semibold text-muted";
export const OVERVIEW_LINK_CLASS =
  "cursor-pointer rounded text-sm font-medium text-accent-primary hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40";

export function ShareBar({ pct, color }: { pct: number | null; color?: string }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-accent-soft" aria-hidden="true">
      <span
        className="block h-full rounded-full"
        style={{
          width: `${Math.max(0, Math.min(100, pct ?? 0))}%`,
          background: color ?? "var(--accent-primary)",
        }}
      />
    </span>
  );
}
