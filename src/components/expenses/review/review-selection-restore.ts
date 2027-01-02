import type { ReviewQueueResponse } from "@/features/expenses/types";

type ReviewSelectionData = {
  queue: ReadonlyArray<Pick<ReviewQueueResponse["queue"][number], "id">>;
  focusTransaction?: Pick<ReviewQueueResponse["queue"][number], "id"> | null;
};

/**
 * Picks the open row when queue data arrives. The current row wins while the new
 * data still contains it, so a late response cannot undo a click. Pass
 * `requestedId` only when the user has just navigated to a specific transaction.
 */
export function resolveOpenTransactionId(
  currentId: string | null,
  data: ReviewSelectionData,
  requestedId: string | null = null,
): string | null {
  if (requestedId) return requestedId;
  if (
    currentId &&
    (data.focusTransaction?.id === currentId ||
      data.queue.some((transaction) => transaction.id === currentId))
  ) {
    return currentId;
  }
  return data.focusTransaction?.id ?? data.queue[0]?.id ?? null;
}

/** Keeps the marked rows that the new queue still contains. */
export function keepMarkedIds(markedIds: string[], data: ReviewSelectionData): string[] {
  return markedIds.filter((id) => data.queue.some((transaction) => transaction.id === id));
}
