"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { ImportDetectedStatement } from "./import-detected-statement";
import { StatementPreviewRows } from "./import-preview-rows";
import { ImportSaveOutcome } from "./import-save-outcome";
import type {
  PreviewResponse,
  RowDecision,
  SaveOutcome,
  SavedImportSummary,
  SaveState,
} from "./import-types";
import { ImportUploadForm } from "./import-upload-form";

type ImportPreviewClientProps = {
  workspaceCurrency: string;
};

type PendingSave = {
  file: File;
  workspaceCurrency: string;
  preview: PreviewResponse;
};

export function ImportPreviewClient({ workspaceCurrency }: ImportPreviewClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<PreviewResponse | null>(null);
  const [accountOwner, setAccountOwner] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rowDecisions, setRowDecisions] = useState<Record<string, RowDecision>>({});
  const [pendingSave, setPendingSave] = useState<PendingSave | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveOutcome, setSaveOutcome] = useState<SaveOutcome | null>(null);
  const [lastSavedImport, setLastSavedImport] = useState<SavedImportSummary | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [fileInputVersion, setFileInputVersion] = useState(0);
  const latestPreviewRequestId = useRef(0);

  function clearPreview() {
    setError(null);
    setResult(null);
    setPendingSave(null);
    setRowDecisions({});
    setSaveState("idle");
    setSaveOutcome(null);
    setLastSavedImport(null);
  }

  function showPreviewFailure() {
    setError("Could not preview this file right now. Please try again.");
    setFileInputVersion((current) => current + 1);
  }

  async function handleSubmit(formData: FormData): Promise<boolean> {
    const previewRequestId = ++latestPreviewRequestId.current;
    const workspaceCurrencyValue = formData.get("workspaceCurrency");
    const selectedWorkspaceCurrency =
      typeof workspaceCurrencyValue === "string" ? workspaceCurrencyValue : workspaceCurrency;

    let response: Response;
    let data: PreviewResponse | { error?: string };
    try {
      response = await fetch("/api/imports/preview", {
        method: "POST",
        body: formData,
      });
      data = (await response.json()) as PreviewResponse | { error?: string };
    } catch {
      if (previewRequestId === latestPreviewRequestId.current) showPreviewFailure();
      return false;
    }

    if (previewRequestId !== latestPreviewRequestId.current) return false;

    if (!response.ok) {
      showPreviewFailure();
      return false;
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
    return true;
  }

  async function handleSaveImport() {
    if (!pendingSave || !accountOwner) {
      return;
    }

    const previewRequestId = latestPreviewRequestId.current;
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
      if (previewRequestId !== latestPreviewRequestId.current) return;
      const savedImport = data.import ?? null;

      setSaveOutcome({
        transactionCount: data.transactionCount ?? 0,
        duplicateTransactionCount: data.duplicateTransactionCount ?? 0,
        automaticRuleCount: data.automaticRuleCount ?? 0,
        updatedCount: data.updatedCount ?? 0,
        newlyValuedCount: Math.max(0, (pendingSave.preview.pendingFxCount ?? 0) - (data.pendingFxCount ?? pendingSave.preview.pendingFxCount ?? 0)),
      });

      if (savedImport) setLastSavedImport(savedImport);

      if (!response.ok) {
        if (response.status === 404 || response.status === 405) {
          setSaveState("error");
        setError(
            "Saving is not connected yet. The preview works, but the persisted import endpoint is not available.",
          );
          return;
        }

        if (data.status === "review_required") {
          clearPreview();
          startTransition(async () => {
            if (await handleSubmit(formData)) {
              setAccountOwner(accountOwner);
              setError("The saved purchases changed. Review the refreshed matches before saving.");
            }
          });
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
      if (previewRequestId !== latestPreviewRequestId.current) return;
      setSaveState("error");
      setError("Could not save this import right now. Please try again.");
    }
  }

  function handleImportAnotherFile() {
    clearPreview();
    setSelectedFileName(null);
    setFileInputVersion((current) => current + 1);
  }

  function submitPreview(formData: FormData) {
    clearPreview();
    startTransition(async () => {
      await handleSubmit(formData);
    });
  }

  function refreshBeforeOpeningStatement() {
    router.refresh();
  }

  const matchingRows = result?.ambiguousRows ?? [];
  const hasImportableRows = Boolean(result?.newTransactionCount || matchingRows.length);
  const isAlreadyImported = Boolean(result && (result.existingImport || !hasImportableRows));
  const keepRows = matchingRows.filter(row => rowDecisions[row.key] === "keep");
  const newCount = (result?.newTransactionCount ?? 0) + keepRows.length;
  const skipCount = (result?.duplicateTransactionCount ?? 0) + matchingRows.filter(row => rowDecisions[row.key] === "skip").length;
  const handledCount = accountOwner && accountOwner !== "joint"
    ? (result?.automaticRuleCountWithOwner ?? 0) + keepRows.filter(row => row.autoWithOwner).length
    : (result?.automaticRuleCountWithoutOwner ?? 0) + keepRows.filter(row => row.autoWithoutOwner).length;
  const hasSavedOutcome = saveState === "saved" || saveState === "duplicate";
  const uploadStatusCopy = isPending
    ? "Reading the file…"
    : isAlreadyImported
      ? "This file is already imported."
      : selectedFileName
        ? "Review the rows below before saving."
        : "Max or Cal, CSV or Excel. Or drop a file here.";

  return (
    <section className="flex min-w-0 flex-col gap-6">
      <ImportUploadForm
        workspaceCurrency={workspaceCurrency}
        isPending={isPending}
        isSaving={saveState === "saving"}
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
          isAlreadyImported={isAlreadyImported}
          hasSavedOutcome={hasSavedOutcome}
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
          {isAlreadyImported ? null : hasSavedOutcome ? (
            <ImportSaveOutcome
              isDuplicate={saveState === "duplicate"}
              saveOutcome={saveOutcome}
              lastSavedImport={lastSavedImport}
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
          <StatementPreviewRows rows={result.previewTransactions} />
        </ImportDetectedStatement>
      ) : null}
    </section>
  );
}
