import { useSyncExternalStore } from "react";

const reviewStackedQuery = "(max-width: 960px)";

function subscribeReviewStacked(onStoreChange: () => void) {
  const media = window.matchMedia(reviewStackedQuery);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getReviewStackedSnapshot() {
  return window.matchMedia(reviewStackedQuery).matches;
}

function getReviewStackedServerSnapshot() {
  return false;
}

export function useReviewStacked() {
  return useSyncExternalStore(
    subscribeReviewStacked,
    getReviewStackedSnapshot,
    getReviewStackedServerSnapshot,
  );
}
