"use client";

import { useSearchParamAction } from "@/components/app-shell/use-search-param-action";

export function useOpenManualEntryFromUrl(startNewManualEntry: () => void) {
  useSearchParamAction("add", "manual", startNewManualEntry);
}
