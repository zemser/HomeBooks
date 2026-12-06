import { Button } from "@/components/ui/button";
import type { ExpensesPageData } from "@/features/expenses/types";

export function HistoryPagination({
  pagination,
  setPage,
}: {
  pagination: ExpensesPageData["pagination"];
  setPage: (update: (current: number) => number) => void;
}) {
  if (pagination.filteredCount <= 0) return null;

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3"
      aria-label="History pages"
    >
      <Button
        variant="secondary"
        disabled={pagination.page <= 1}
        onClick={() => setPage((current) => Math.max(current - 1, 1))}
      >
        Previous page
      </Button>
      <p className="text-sm text-muted tabular-nums-lining" aria-live="polite">
        Page <strong className="font-semibold text-primary">{pagination.page}</strong> of{" "}
        <strong className="font-semibold text-primary">{pagination.totalPages}</strong>
      </p>
      <Button
        variant="secondary"
        disabled={pagination.page >= pagination.totalPages}
        onClick={() => setPage((current) => Math.min(current + 1, pagination.totalPages))}
      >
        Next page
      </Button>
    </nav>
  );
}
