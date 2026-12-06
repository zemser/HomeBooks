"use client";

type ImportUploadFormProps = {
  workspaceCurrency: string;
  isPending: boolean;
  selectedFileName: string | null;
  fileInputVersion: number;
  statusCopy: string;
  error: string | null;
  onFileNameChange: (fileName: string | null) => void;
  onSubmit: (formData: FormData) => void;
};

export function ImportUploadForm({
  workspaceCurrency,
  isPending,
  selectedFileName,
  fileInputVersion,
  statusCopy,
  error,
  onFileNameChange,
  onSubmit,
}: ImportUploadFormProps) {
  return (
      <article className="card">
        <h2>Import bank statement</h2>

        <form
          className="stack"
          action={onSubmit}
        >
          <input type="hidden" name="workspaceCurrency" value={workspaceCurrency} />

          <label className={`file-dropzone${isPending ? " is-reading" : ""}`} aria-busy={isPending}>
            <input
              key={fileInputVersion}
              className="file-input"
              type="file"
              name="file"
              accept=".xlsx,.csv"
              required
              aria-label="Statement file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                onFileNameChange(file ? file.name : null);

                if (file && event.currentTarget.form) {
                  onSubmit(new FormData(event.currentTarget.form));
                }
              }}
            />
            <span className="file-dropzone-copy">
              <strong>{selectedFileName ?? "Choose a statement"}</strong>
              <span aria-live="polite">
                {statusCopy}
              </span>
            </span>
          </label>
        </form>

        {error ? (
          <div className="import-feedback">
            <p className="status error" role="alert">{error}</p>
          </div>
        ) : null}
      </article>
  );
}
