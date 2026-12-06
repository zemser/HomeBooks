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
    <nav className="review-pagination" aria-label="History pages">
      <button
        className="button button-secondary"
        type="button"
        disabled={pagination.page <= 1}
        onClick={() => setPage((current) => Math.max(current - 1, 1))}
      >
        Previous page
      </button>
      <p aria-live="polite">
        Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong>
      </p>
      <button
        className="button button-secondary"
        type="button"
        disabled={pagination.page >= pagination.totalPages}
        onClick={() => setPage((current) => Math.min(current + 1, pagination.totalPages))}
      >
        Next page
      </button>
    </nav>
  );
}
