"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { ImportDetectedStatement } from "./import-detected-statement";
import { PreviewRows } from "./import-preview-rows";
import { ImportSaveOutcome } from "./import-save-outcome";
import type {
  PreviewResponse,
  RowDecision,
  SaveOutcome,
  SavedImportSummary,
  SaveState,
} from "./import-types";
import { ImportUploadForm } from "./import-upload-form";
import { SavedStatementsList } from "./saved-statements-list";

type ImportPreviewClientProps = {
  savedImports?: SavedImportSummary[];
  workspaceCurrency: string;
  currentMemberId?: string;
  mode?: "all" | "upload" | "history";
};

type PendingSave = {
  file: File;
  workspaceCurrency: string;
  preview: PreviewResponse;
};

const EMPTY_SAVED_IMPORTS: SavedImportSummary[] = [];
const PREVIEW_ROW_LIMIT = 5;

export function ImportPreviewClient({
  savedImports = EMPTY_SAVED_IMPORTS,
  workspaceCurrency: initialWorkspaceCurrency,
  currentMemberId,
  mode = "all",
}: ImportPreviewClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [workspaceCurrency, setWorkspaceCurrency] = useState(initialWorkspaceCurrency);
  const [result, setResult] = useState<PreviewResponse | null>(null);
  const [accountOwner, setAccountOwner] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rowDecisions, setRowDecisions] = useState<Record<string, RowDecision>>({});
  const [pendingSave, setPendingSave] = useState<PendingSave | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveOutcome, setSaveOutcome] = useState<SaveOutcome | null>(null);
  const [savedImportList, setSavedImportList] = useState(savedImports);
  const [lastSavedImportId, setLastSavedImportId] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [fileInputVersion, setFileInputVersion] = useState(0);

  useEffect(() => {
    setSavedImportList(savedImports);
  }, [savedImports]);

  useEffect(() => {
    setWorkspaceCurrency(initialWorkspaceCurrency);
  }, [initialWorkspaceCurrency]);

  useEffect(() => {
    setSelectedFileName(null);
  }, [initialWorkspaceCurrency]);

  useEffect(() => {
    if (mode === "upload") return;

    let isMounted = true;

    async function refreshSavedImports() {
      try {
        const response = await fetch("/api/imports", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as {
          savedImports?: SavedImportSummary[];
          workspaceCurrency?: string;
        };

        if (!isMounted) return;
        if (data.savedImports) setSavedImportList(data.savedImports);
        if (data.workspaceCurrency) setWorkspaceCurrency(data.workspaceCurrency);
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
  }, [mode]);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setResult(null);
    setPendingSave(null);
    setRowDecisions({});
    setSaveState("idle");
    setSaveOutcome(null);

    const workspaceCurrencyValue = formData.get("workspaceCurrency");
    const selectedWorkspaceCurrency =
      typeof workspaceCurrencyValue === "string" ? workspaceCurrencyValue : workspaceCurrency;

    const response = await fetch("/api/imports/preview", {
      method: "POST",
      body: formData,
    });

    const data = (await response.json()) as PreviewResponse | { error?: string };

    if (!response.ok) {
      setError("Could not preview this file right now. Please try again.");
      return;
    }

    const preview = data as PreviewResponse;
    const file = formData.get("file");

    if (file instanceof File) {
      setPendingSave({
        file,
        workspaceCurrency: selectedWorkspaceCurrency,
        preview,
      });
    }

    setAccountOwner(preview.accountOwnerMemberId ?? "");
    setResult(preview);
  }

  async function handleSaveImport() {
    if (!pendingSave || !accountOwner) {
      return;
    }

    setError(null);
    setSaveState("saving");

    const formData = new FormData();
    formData.append("file", pendingSave.file);
    formData.append("rowDecisions", JSON.stringify(rowDecisions));
    formData.append("workspaceCurrency", pendingSave.workspaceCurrency);
    formData.append("importType", "bank");
    formData.append("accountOwnerMemberId", accountOwner);
    formData.append(
      "preview",
      JSON.stringify({
        detectedTemplate: pendingSave.preview.detectedTemplate,
        accountLabel: pendingSave.preview.accountLabel,
        statementLabel: pendingSave.preview.statementLabel,
        transactionCount: pendingSave.preview.transactionCount,
      }),
    );

    try {
      const response = await fetch("/api/imports", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json().catch(() => ({}))) as {
        status?: string;
        duplicate?: boolean;
        transactionCount?: number;
        duplicateTransactionCount?: number;
        automaticRuleCount?: number;
        updatedCount?: number;
        pendingFxCount?: number;
        message?: string;
        error?: string;
        import?: SavedImportSummary | null;
      };
      const savedImport = data.import ?? null;

      setSaveOutcome({
        transactionCount: data.transactionCount ?? 0,
        duplicateTransactionCount: data.duplicateTransactionCount ?? 0,
        automaticRuleCount: data.automaticRuleCount ?? 0,
        updatedCount: data.updatedCount ?? 0,
        newlyValuedCount: Math.max(0, (pendingSave.preview.pendingFxCount ?? 0) - (data.pendingFxCount ?? pendingSave.preview.pendingFxCount ?? 0)),
      });

      if (savedImport) {
        setSavedImportList((current) => [
          savedImport,
          ...current.filter((item) => item.id !== savedImport.id),
        ]);
        setLastSavedImportId(savedImport.id);
      }

      if (!response.ok) {
        if (response.status === 404 || response.status === 405) {
          setSaveState("error");
        setError(
            "Saving is not connected yet. The preview works, but the persisted import endpoint is not available.",
          );
          return;
        }

        if (data.status === "review_required") {
          await handleSubmit(formData);
          setAccountOwner(accountOwner);
          setError("The saved purchases changed. Review the refreshed matches before saving.");
          return;
        }
        if (response.status === 409 || data.duplicate || data.status === "duplicate") {
          setSaveState("duplicate");
          return;
        }

        setSaveState("error");
        setError("Could not save this import right now. Please try again.");
        return;
      }

      if (data.duplicate || data.status === "duplicate") {
        setSaveState("duplicate");
        return;
      }

      setSaveState("saved");
      router.refresh();
    } catch {
      setSaveState("error");
      setError("Could not save this import right now. Please try again.");
    }
  }

  function handleImportAnotherFile() {
    setError(null);
    setResult(null);
    setPendingSave(null);
    setRowDecisions({});
    setSaveState("idle");
    setSaveOutcome(null);
    setSelectedFileName(null);
    setFileInputVersion((current) => current + 1);
  }

  function submitPreview(formData: FormData) {
    startTransition(() => void handleSubmit(formData));
  }

  function refreshBeforeOpeningStatement() {
    router.refresh();
  }

  const highlightedImport =
    savedImportList.find((item) => item.id === lastSavedImportId) ?? savedImportList[0] ?? null;
  const matchingRows = result?.ambiguousRows ?? [];
  const hasImportableRows = Boolean(result?.newTransactionCount || matchingRows.length);
  const keepRows = matchingRows.filter(row => rowDecisions[row.key] === "keep");
  const newCount = (result?.newTransactionCount ?? 0) + keepRows.length;
  const skipCount = (result?.duplicateTransactionCount ?? 0) + matchingRows.filter(row => rowDecisions[row.key] === "skip").length;
  const handledCount = accountOwner && accountOwner !== "joint"
    ? (result?.automaticRuleCountWithOwner ?? 0) + keepRows.filter(row => row.autoWithOwner).length
    : (result?.automaticRuleCountWithoutOwner ?? 0) + keepRows.filter(row => row.autoWithoutOwner).length;
  const hasSavedOutcome = saveState === "saved" || saveState === "duplicate";
  const uploadStatusCopy = isPending
    ? "Reading the file…"
    : result?.existingImport || (result && !hasImportableRows)
      ? "This file is already imported."
      : selectedFileName
        ? "Review the rows below before saving."
        : "Max or Cal, CSV or Excel. Or drop a file here.";

  return (
    <section className="flex min-w-0 flex-col gap-6">
      {mode !== "history" ? (
        <>
          <ImportUploadForm
            workspaceCurrency={workspaceCurrency}
            isPending={isPending}
            selectedFileName={selectedFileName}
            fileInputVersion={fileInputVersion}
            statusCopy={uploadStatusCopy}
            error={error}
            onFileNameChange={setSelectedFileName}
            onRejectFile={() => setError("This file type is not supported. Choose a CSV or Excel statement.")}
            onSubmit={submitPreview}
          />

          {result ? (
            <ImportDetectedStatement
              result={result}
              hasSavedOutcome={hasSavedOutcome}
              hasImportableRows={hasImportableRows}
              saveState={saveState}
              accountOwner={accountOwner}
              onAccountOwnerChange={setAccountOwner}
              rowDecisions={rowDecisions}
              onRowDecisionChange={(rowKey, decision) =>
                setRowDecisions((current) => ({ ...current, [rowKey]: decision }))
              }
              newCount={newCount}
              skipCount={skipCount}
              handledCount={handledCount}
              onOpenStatement={refreshBeforeOpeningStatement}
              onImportAnotherFile={handleImportAnotherFile}
            >
              {result.existingImport || !hasImportableRows ? null : hasSavedOutcome ? (
                <ImportSaveOutcome
                  isDuplicate={saveState === "duplicate"}
                  saveOutcome={saveOutcome}
                  highlightedImport={highlightedImport}
                  lastSavedImportId={lastSavedImportId}
                  onOpenStatement={refreshBeforeOpeningStatement}
                  onImportAnotherFile={handleImportAnotherFile}
                />
              ) : (
                <Button
                  className="self-start"
                  onClick={() => void handleSaveImport()}
                  disabled={!accountOwner || Boolean(result.ambiguousRows?.some(row => !rowDecisions[row.key]))}
                  loading={saveState === "saving"}
                >
                  {saveState === "saving"
                    ? "Importing…"
                    : !accountOwner
                      ? "Choose who this account belongs to"
                      : `Import ${newCount} new transaction${newCount === 1 ? "" : "s"}`}
                </Button>
              )}
              <PreviewRows
                ariaLabel="Statement preview"
                rows={result.previewTransactions.slice(0, PREVIEW_ROW_LIMIT)}
              />
              {result.previewTransactions.length > PREVIEW_ROW_LIMIT ? (
                <details className="group min-w-0 rounded-xl border border-default bg-surface shadow-card">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold text-primary outline-none hover:bg-subtle/60 focus-visible:ring-2 focus-visible:ring-accent-primary/40 [&::-webkit-details-marker]:hidden">
                    <span>Show the other {result.previewTransactions.length - PREVIEW_ROW_LIMIT} rows</span>
                    <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                  </summary>
                  <div className="border-t border-default">
                    <PreviewRows
                      borderless
                      ariaLabel="Remaining statement rows"
                      rows={result.previewTransactions.slice(PREVIEW_ROW_LIMIT)}
                    />
                  </div>
                </details>
              ) : null}
            </ImportDetectedStatement>
          ) : null}
        </>
      ) : null}

      {mode !== "upload" && savedImportList.length > 0 ? (
        <SavedStatementsList
          savedImports={savedImportList}
          currentMemberId={currentMemberId}
          onOpenStatement={refreshBeforeOpeningStatement}
        />
      ) : null}
    </section>
  );
}
