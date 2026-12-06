"use client";

import { useId } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { MoneyAmount } from "@/components/ui/money-amount";
import { Select } from "@/components/ui/select";
import { StatusBanner } from "@/components/ui/status-banner";
import { formatMoneyDisplay } from "@/features/expenses/presentation";

import { formatSavedAt, formatTemplateName, reviewImportHref } from "./import-format";
import type { PreviewResponse, RowDecision, SaveState } from "./import-types";

type ImportDetectedStatementProps = {
  result: PreviewResponse;
  isAlreadyImported: boolean;
  hasSavedOutcome: boolean;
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
  isAlreadyImported,
  hasSavedOutcome,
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
  const fieldId = useId();
  const statementDetails = [
    { label: "Bank", value: formatTemplateName(result.detectedTemplate.id) },
    { label: "Account", value: result.accountLabel ?? "Not detected" },
    { label: "Period", value: result.statementLabel ?? "Not detected" },
  ];
  const importCheckCounts = [
    { label: "New transactions", value: newCount },
    { label: "Rows to skip", value: skipCount },
    { label: "Handled by saved rules", value: handledCount },
    { label: "Will need review", value: Math.max(newCount - handledCount, 0) },
  ];

  return (
    <Card as="article" className="flex min-w-0 flex-col gap-5" aria-labelledby={`${fieldId}-title`}>
      <CardTitle id={`${fieldId}-title`}>Detected statement</CardTitle>
      <dl className="grid gap-4 sm:grid-cols-3">
        {statementDetails.map((detail) => (
          <div className="min-w-0 space-y-1" key={detail.label}>
            <dt className="text-xs font-medium text-muted">{detail.label}</dt>
            <dd className="text-sm font-medium text-primary [overflow-wrap:anywhere]">
              <span dir="auto">{detail.value}</span>
            </dd>
          </div>
        ))}
      </dl>

      {!hasSavedOutcome && !isAlreadyImported ? (
        <Field className="max-w-md">
          <FieldLabel htmlFor={`${fieldId}-owner`}>This account belongs to</FieldLabel>
          <Select
            id={`${fieldId}-owner`}
            aria-describedby={`${fieldId}-owner-hint`}
            value={accountOwner}
            onChange={(event) => onAccountOwnerChange(event.target.value)}
            disabled={saveState === "saving"}
          >
            <option value="">Choose account owner</option>
            {result.members.map((member) => <option key={member.id} value={member.id}>{member.displayName}</option>)}
            <option value="joint">Joint or unknown — review people individually</option>
          </Select>
          <FieldDescription id={`${fieldId}-owner-hint`}>
            Saved rules use this owner for who paid, personal spending, and income.
          </FieldDescription>
        </Field>
      ) : null}

      {isAlreadyImported ? (
        <StatusBanner tone="warning" role="group" aria-labelledby={`${fieldId}-duplicate-title`}>
          <div role="status" className="space-y-0.5">
            <p id={`${fieldId}-duplicate-title`} className="font-semibold leading-5">
              This file is already in the workspace
            </p>
            <p>
              {result.existingImport
                ? `Saved ${formatSavedAt(result.existingImport.createdAt)} as ${result.existingImport.originalFilename}. Nothing new was added.`
                : `All ${result.transactionCount} transactions in this file are already saved, so there is nothing new to import.`}
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {result.existingImport ? (
              <ButtonLink href={reviewImportHref(result.existingImport.id)} onClick={onOpenStatement}>
                Open the saved statement
              </ButtonLink>
            ) : null}
            <Button variant="secondary" onClick={onImportAnotherFile}>
              Choose a different file
            </Button>
          </div>
        </StatusBanner>
      ) : (
        <StatusBanner tone="info" title="Here’s what will happen" role="group" aria-label="Here’s what will happen">
          <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {importCheckCounts.map((count) => (
              <div className="flex flex-col-reverse gap-0.5" key={count.label}>
                <dt className="text-xs">{count.label}</dt>
                <dd className="text-xl font-semibold text-primary tabular-nums-lining" dir="ltr">{count.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs">
            Existing transactions will not be added again. Saved rules apply only to new exact merchant matches.
          </p>
        </StatusBanner>
      )}

      {Boolean(result.ambiguousRows?.length) && !result.existingImport && !hasSavedOutcome && (
        <fieldset className="flex min-w-0 flex-col gap-4 rounded-xl border border-default p-4">
          <legend className="px-1 text-sm font-semibold text-primary">Review matching purchases</legend>
          {result.ambiguousRows?.map((row, index) => (
            <Field key={row.key}>
              <FieldLabel htmlFor={`${fieldId}-row-${index}`} className="leading-snug">
                <span dir="auto">{row.sheet}</span>, row {row.row} · <span dir="ltr" className="tabular-nums-lining">{row.date}</span>
                {" · "}<span dir="auto">{row.merchant}</span> · <MoneyAmount formatted={formatMoneyDisplay(row.amount, row.currency)} />
              </FieldLabel>
              <FieldDescription id={`${fieldId}-row-${index}-hint`}>
                {row.existingMatchCount} matching saved purchases
              </FieldDescription>
              <Select
                id={`${fieldId}-row-${index}`}
                aria-describedby={`${fieldId}-row-${index}-hint`}
                wrapperClassName="max-w-md"
                value={rowDecisions[row.key] ?? ""}
                onChange={(event) => {
                  const action = event.target.value;
                  if (action === "keep" || action === "skip") onRowDecisionChange(row.key, action);
                }}
              >
                <option value="" disabled>Choose an action</option>
                <option value="keep">Import as a separate purchase</option>
                <option value="skip">Skip this row</option>
              </Select>
            </Field>
          ))}
        </fieldset>
      )}
      {result.warnings.length > 0 && !result.existingImport ? (
        <div className="flex flex-col gap-2">
          {result.warnings.map((warning) => (
            <StatusBanner tone="warning" key={warning}>{warning}</StatusBanner>
          ))}
        </div>
      ) : null}

      {children}
    </Card>
  );
}
