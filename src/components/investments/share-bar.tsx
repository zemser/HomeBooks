export function ShareBar({ pct, color }: { pct: number | null; color?: string }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-accent-soft" aria-hidden="true" data-testid="share-bar">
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
