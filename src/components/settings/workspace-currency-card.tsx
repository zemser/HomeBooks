"use client";

import type { WorkspaceSettingsSnapshot } from "@/features/workspaces/types";

export function WorkspaceCurrencyCard({
  settings,
  baseCurrencyDraft,
  setBaseCurrencyDraft,
  normalizedBaseCurrencyDraft,
  isBaseCurrencyDraftValid,
  isSaving,
  isSavingBaseCurrency,
  onSaveBaseCurrency,
}: {
  settings: WorkspaceSettingsSnapshot;
  baseCurrencyDraft: string;
  setBaseCurrencyDraft: (next: string) => void;
  normalizedBaseCurrencyDraft: string;
  isBaseCurrencyDraftValid: boolean;
  isSaving: boolean;
  isSavingBaseCurrency: boolean;
  onSaveBaseCurrency: () => void;
}) {
  return (
    <article className="card stack compact" id="currency">
      <div className="page-actions">
        <div>
          <h2>Workspace currency</h2>
          <p className="muted-text">
            This is the base currency used by imports, manual entries, recurring generation,
            and reporting. It stays editable only before the workspace has real financial data.
          </p>
        </div>
      </div>

      <form
        className="inline-form currency-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSaveBaseCurrency();
        }}
      >
        <label className="field">
          <span>Base currency</span>
          <input
            className="input currency-input"
            value={baseCurrencyDraft}
            onChange={(event) => setBaseCurrencyDraft(event.target.value.toUpperCase())}
            placeholder="ILS"
            maxLength={3}
            disabled={!settings.canUpdateBaseCurrency || isSavingBaseCurrency}
          />
        </label>
        <div className="field">
          <span>&nbsp;</span>
          <button
            className="button"
            type="submit"
            disabled={
              isSaving
              || isSavingBaseCurrency
              || !settings.canUpdateBaseCurrency
              || !isBaseCurrencyDraftValid
              || normalizedBaseCurrencyDraft === settings.baseCurrency
            }
          >
            {isSavingBaseCurrency ? "Saving..." : "Save currency"}
          </button>
        </div>
      </form>

      <p className="muted-text">
        {settings.canUpdateBaseCurrency
          ? "Safe to edit now because the workspace does not have financial records yet."
          : settings.baseCurrencyLockReason}
      </p>
    </article>
  );
}
