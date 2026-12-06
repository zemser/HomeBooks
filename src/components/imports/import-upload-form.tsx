"use client";

import { useRef } from "react";

import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Dropzone } from "@/components/ui/dropzone";
import { StatusBanner } from "@/components/ui/status-banner";

type ImportUploadFormProps = {
  workspaceCurrency: string;
  isPending: boolean;
  isSaving: boolean;
  selectedFileName: string | null;
  fileInputVersion: number;
  statusCopy: string;
  error: string | null;
  onFileNameChange: (fileName: string | null) => void;
  onRejectFile: () => void;
  onSubmit: (formData: FormData) => void;
};

export function ImportUploadForm({
  workspaceCurrency,
  isPending,
  isSaving,
  selectedFileName,
  fileInputVersion,
  statusCopy,
  error,
  onFileNameChange,
  onRejectFile,
  onSubmit,
}: ImportUploadFormProps) {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <Card as="article" className="flex flex-col gap-4">
      <div className="space-y-1">
        <CardTitle>Import bank statement</CardTitle>
        <CardDescription>You check the rows before anything is saved.</CardDescription>
      </div>

      <form ref={formRef} action={onSubmit}>
        <input type="hidden" name="workspaceCurrency" value={workspaceCurrency} />
        <Dropzone
          accept=".xlsx,.csv"
          name="file"
          required
          ariaLabel="Statement file"
          title="Choose a statement"
          fileName={selectedFileName}
          description={statusCopy}
          isBusy={isPending}
          disabled={isSaving}
          inputKey={fileInputVersion}
          onFileSelect={(file) => {
            onFileNameChange(file.name);
            if (formRef.current) onSubmit(new FormData(formRef.current));
          }}
          onReject={onRejectFile}
        />
      </form>

      {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}
    </Card>
  );
}
