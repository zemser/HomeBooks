"use client";

import { useId } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { WorkspaceSettingsSnapshot } from "@/features/workspaces/types";

export function WorkspaceCurrencyCard({
  settings,
  baseCurrencyDraft,
  setBaseCurrencyDraft,
  isAnyMutationPending,
  isSavingBaseCurrency,
  onSaveBaseCurrency,
}: {
  settings: WorkspaceSettingsSnapshot;
  baseCurrencyDraft: string;
  setBaseCurrencyDraft: (next: string) => void;
  isAnyMutationPending: boolean;
  isSavingBaseCurrency: boolean;
  onSaveBaseCurrency: () => void;
}) {
  const fieldId = useId();
  const hintId = `${fieldId}-hint`;
  const normalizedBaseCurrencyDraft = baseCurrencyDraft.trim().toUpperCase();
  const isBaseCurrencyDraftValid = /^[A-Z]{3}$/.test(normalizedBaseCurrencyDraft);

  return (
    <Card id="currency" className="grid gap-4">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <CardTitle>Workspace currency</CardTitle>
          <CardDescription>
            This is the base currency used by imports, manual entries, recurring generation,
            and reporting. It stays editable only before the workspace has real financial data.
          </CardDescription>
        </div>
      </CardHeader>

      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSaveBaseCurrency();
        }}
      >
        <Field className="w-full sm:w-32">
          <FieldLabel htmlFor={`${fieldId}-input`}>Base currency</FieldLabel>
          <Input
            id={`${fieldId}-input`}
            aria-describedby={hintId}
            dir="ltr"
            className="uppercase tabular-nums-lining"
            value={baseCurrencyDraft}
            onChange={(event) => setBaseCurrencyDraft(event.target.value.toUpperCase())}
            placeholder="ILS"
            maxLength={3}
            disabled={!settings.canUpdateBaseCurrency || isSavingBaseCurrency}
          />
        </Field>
        <Button
          type="submit"
          className="max-sm:w-full"
          loading={isSavingBaseCurrency}
          disabled={
            isAnyMutationPending
            || !settings.canUpdateBaseCurrency
            || !isBaseCurrencyDraftValid
            || normalizedBaseCurrencyDraft === settings.baseCurrency
          }
        >
          {isSavingBaseCurrency ? "Saving..." : "Save currency"}
        </Button>
      </form>

      <FieldDescription id={hintId} className="text-sm">
        {settings.canUpdateBaseCurrency
          ? "Safe to edit now because the workspace does not have financial records yet."
          : settings.baseCurrencyLockReason}
      </FieldDescription>
    </Card>
  );
}
