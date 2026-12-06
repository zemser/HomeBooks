"use client";

import Link from "next/link";

import { formatMoneyDisplay } from "@/features/expenses/presentation";

import { formatSavedAt, formatTemplateName, reviewImportHref } from "./import-format";
import type { PreviewResponse, RowDecision, SaveState } from "./import-types";

type ImportDetectedStatementProps = {
  result: PreviewResponse;
  hasSavedOutcome: boolean;
  hasImportableRows: boolean;
  saveState: SaveState;
  accountOwner: string;
  onAccountOwnerChange: (value: string) => void;
  rowDecisions: Record<string, RowDecision>;
  onRowDecisionChange: (rowKey: string, decision: RowDecision) => void;
  newCount: number;
  skipCount: number;
  handledCount: number;
  onOpenStatement: () => void;
  onImportAnotherFile: () => void;
  children: React.ReactNode;
};

export function ImportDetectedStatement({
  result,
  hasSavedOutcome,
  hasImportableRows,
  saveState,
  accountOwner,
  onAccountOwnerChange,
  rowDecisions,
  onRowDecisionChange,
  newCount,
  skipCount,
  handledCount,
  onOpenStatement,
  onImportAnotherFile,
  children,
}: ImportDetectedStatementProps) {
  return (
        <section className="stack">
          <article className="card stack">
            <h2>Detected statement</h2>
            <div className="meta-grid">
              <div>
                <strong>Bank</strong>
                <p>{formatTemplateName(result.detectedTemplate.id)}</p>
              </div>
              <div>
                <strong>Account</strong>
                <p>{result.accountLabel ?? "Not detected"}</p>
              </div>
              <div>
                <strong>Period</strong>
                <p>{result.statementLabel ?? "Not detected"}</p>
              </div>
            </div>

            {!hasSavedOutcome && !result.existingImport && hasImportableRows ? (
              <label className="field">
                <span>This account belongs to</span>
                <select className="input" aria-label="This account belongs to" value={accountOwner} onChange={(event) => onAccountOwnerChange(event.target.value)} disabled={saveState === "saving"}>
                  <option value="">Choose account owner</option>
                  {result.members.map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}
                  <option value="joint">Joint or unknown — review people individually</option>
                </select>
                <span className="helper-text">Saved rules use this owner for who paid, personal spending, and income.</span>
              </label>
            ) : null}

            {result.existingImport || !hasImportableRows ? (
              <section className="import-check" aria-labelledby="import-blocked-title">
                <div>
                  <span className="eyebrow">Already imported</span>
                  <h3 id="import-blocked-title">This file is already in the workspace</h3>
                </div>
                <p className="status warning" role="status">
                  {result.existingImport
                    ? `Saved ${formatSavedAt(result.existingImport.createdAt)} as ${result.existingImport.originalFilename}. Nothing new was added.`
                    : `All ${result.transactionCount} transactions in this file are already saved, so there is nothing new to import.`}
                </p>
                <div className="action-row">
                  {result.existingImport ? (
                    <Link
                      className="button"
                      href={reviewImportHref(result.existingImport.id)}
                      onClick={onOpenStatement}
                    >
                      Open the saved statement
                    </Link>
                  ) : null}
                  <button
                    className="button button-secondary"
                    type="button"
                    onClick={onImportAnotherFile}
                  >
                    Choose a different file
                  </button>
                </div>
              </section>
            ) : (
            <section className="import-check" aria-labelledby="import-check-title">
              <div>
                <span className="eyebrow">Import check</span>
                <h3 id="import-check-title">Here’s what will happen</h3>
              </div>
              <div className="import-check-grid">
                <div>
                  <strong>{newCount}</strong>
                  <span>New transactions</span>
                </div>
                <div>
                  <strong>{skipCount}</strong>
                  <span>Rows to skip</span>
                </div>
                <div>
                  <strong>{handledCount}</strong>
                  <span>Handled by saved rules</span>
                </div>
                <div>
                  <strong>{Math.max(newCount - handledCount, 0)}</strong>
                  <span>Will need review</span>
                </div>
              </div>
              <p className="helper-text">
                Existing transactions will not be added again. Saved rules apply only to new exact merchant matches.
              </p>
            </section>
            )}

            {Boolean(result.ambiguousRows?.length) && !result.existingImport && !hasSavedOutcome && (
              <fieldset className="stack compact">
                <legend>Review matching purchases</legend>
                {result.ambiguousRows?.map(row => (
                  <label key={row.key} className="field">
                    <span>{row.sheet}, row {row.row} · {row.date} · {row.merchant} · {formatMoneyDisplay(row.amount, row.currency)}</span>
                    <span className="helper-text">{row.existingMatchCount} matching saved purchases</span>
                    <select className="input" value={rowDecisions[row.key] ?? ""} onChange={event => {
                      const action = event.target.value;
                      if (action === "keep" || action === "skip") onRowDecisionChange(row.key, action);
                    }}>
                      <option value="" disabled>Choose an action</option>
                      <option value="keep">Import as a separate purchase</option>
                      <option value="skip">Skip this row</option>
                    </select>
                  </label>
                ))}
              </fieldset>
            )}
            {result.warnings.length > 0 && !result.existingImport ? (
              <div className="stack">
                {result.warnings.map((warning) => (
                  <p className="status warning" key={warning}>
                    {warning}
                  </p>
                ))}
              </div>
            ) : null}

            {children}
          </article>
        </section>
  );
}
