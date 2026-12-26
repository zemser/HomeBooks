"use client";

import { useSearchParamAction } from "@/components/app-shell/use-search-param-action";

export function useOpenUpdateFromUrl(openUpdate: (account: null, file: null) => void) {
  useSearchParamAction("update", "1", () => openUpdate(null, null));
}
