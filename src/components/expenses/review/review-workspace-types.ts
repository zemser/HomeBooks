import type { useReviewActions } from "./use-review-actions";
import type { useReviewMutations } from "./use-review-mutations";
import type { useReviewQueueLoader } from "./use-review-queue-loader";
import type { useReviewSelection } from "./use-review-selection";
import type { useReviewWorkspaceState } from "./use-review-workspace-state";

export type ReviewWorkspaceState = ReturnType<typeof useReviewWorkspaceState>;
export type ReviewSelection = ReturnType<typeof useReviewSelection>;
export type ReviewActions = ReturnType<typeof useReviewActions>;
export type ReviewQueueLoader = ReturnType<typeof useReviewQueueLoader>;
export type ReviewMutations = ReturnType<typeof useReviewMutations>;
