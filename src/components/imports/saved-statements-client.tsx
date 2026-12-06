"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import type { SavedImportSummary } from "./import-types";
import { SavedStatementsList } from "./saved-statements-list";

type SavedStatementsClientProps = {
  savedImports: SavedImportSummary[];
  currentMemberId?: string;
};

export function SavedStatementsClient({ savedImports, currentMemberId }: SavedStatementsClientProps) {
  const router = useRouter();
  const [savedImportList, setSavedImportList] = useState(savedImports);

  useEffect(() => {
    setSavedImportList(savedImports);
  }, [savedImports]);

  useEffect(() => {
    let isMounted = true;

    async function refreshSavedImports() {
      try {
        const response = await fetch("/api/imports", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { savedImports?: SavedImportSummary[] };

        if (!isMounted) return;
        if (data.savedImports) setSavedImportList(data.savedImports);
      } catch {
        // The server-rendered list remains usable if a background refresh fails.
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") void refreshSavedImports();
    }

    window.addEventListener("pageshow", refreshSavedImports);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      isMounted = false;
      window.removeEventListener("pageshow", refreshSavedImports);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return (
    <section className="flex min-w-0 flex-col gap-6">
      {savedImportList.length > 0 ? (
        <SavedStatementsList
          savedImports={savedImportList}
          currentMemberId={currentMemberId}
          onOpenStatement={() => router.refresh()}
        />
      ) : null}
    </section>
  );
}
