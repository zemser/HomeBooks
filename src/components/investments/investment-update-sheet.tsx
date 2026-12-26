"use client";

import { useEffect, useId, useRef, useState } from "react";

import { formatSnapshotDate } from "@/components/investments/format";
import { InvestmentUpdatePreviewTable } from "@/components/investments/investment-update-preview-table";
import { Button } from "@/components/ui/button";
import { Dropzone } from "@/components/ui/dropzone";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyAmount } from "@/components/ui/money-amount";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { StatusBanner } from "@/components/ui/status-banner";
import { INVESTMENT_PROVIDER_SOURCE_NAME } from "@/features/investments/constants";
import type {
  InvestmentAccountHoldingsSnapshot,
  InvestmentPreviewResult,
} from "@/features/investments/types";
import { normalizeInvestmentAccountLabel } from "@/features/investments/utils";
import type { WorkspaceMemberSettingsItem } from "@/features/workspaces/types";

export type InvestmentUpdateResult = {
  accounts: InvestmentAccountHoldingsSnapshot[] | null;
  message: string;
  tone: "success" | "warning";
  accountId: string | null;
};

type InvestmentSaveResponse = {
  status?: string;
  error?: string;
  accounts?: InvestmentAccountHoldingsSnapshot[];
};

type InvestmentUpdateSheetProps = {
  open: boolean;
  onClose: () => void;
  onSaved: (result: InvestmentUpdateResult) => void;
  initialFile: File | null;
  targetAccount: InvestmentAccountHoldingsSnapshot | null;
  accounts: InvestmentAccountHoldingsSnapshot[];
  members: WorkspaceMemberSettingsItem[];
  currentMemberId: string;
  workspaceCurrency: string;
};

const MAX_LISTED_CHANGES = 4;
const DISCLOSURE_CLASS = "rounded-xl border border-default bg-surface";
const DISCLOSURE_SUMMARY_CLASS =
  "cursor-pointer rounded-xl px-4 py-3 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40";

function holdingKey(name: string, securityId: string | null) {
  const id = securityId?.trim();

  return id ? `id:${id}` : `name:${name.normalize("NFKC").trim().toLowerCase()}`;
}

function canonicalLabel(label: string) {
  try {
    return normalizeInvestmentAccountLabel(label);
  } catch {
    return null;
  }
}

function accountsWithLabel(
  accounts: InvestmentAccountHoldingsSnapshot[],
  provider: InvestmentPreviewResult["provider"],
  label: string,
) {
  const wanted = canonicalLabel(label);
  const sourceName = INVESTMENT_PROVIDER_SOURCE_NAME[provider];

  if (!wanted) {
    return [];
  }

  return accounts.filter(
    (account) =>
      account.sourceName === sourceName && canonicalLabel(account.accountDisplayName) === wanted,
  );
}

function describePositions(names: string[]) {
  const listed = names.slice(0, MAX_LISTED_CHANGES).join(", ");
  const rest = names.length - MAX_LISTED_CHANGES;

  return rest > 0 ? `${listed} and ${rest} more` : listed;
}

export function InvestmentUpdateSheet({
  open,
  onClose,
  onSaved,
  initialFile,
  targetAccount,
  accounts,
  members,
  currentMemberId,
  workspaceCurrency,
}: InvestmentUpdateSheetProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<InvestmentPreviewResult | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ownerMemberId, setOwnerMemberId] = useState(targetAccount?.ownerMemberId ?? currentMemberId);
  const [accountLabel, setAccountLabel] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const initialFileRead = useRef(false);
  const ownerFieldId = useId();
  const labelFieldId = useId();
  const labelHintId = useId();

  async function readFile(nextFile: File) {
    setFile(nextFile);
    setPreview(null);
    setError(null);
    setIsReading(true);

    const formData = new FormData();
    formData.append("file", nextFile);

    try {
      const response = await fetch("/api/investments/preview", { method: "POST", body: formData });
      const payload = (await response.json().catch(() => ({}))) as
        | InvestmentPreviewResult
        | { error?: string };

      if (!response.ok || !("provider" in payload)) {
        setError("error" in payload && payload.error ? payload.error : "Could not read this file.");
        return;
      }

      const sameLabel = payload.accountLabel
        ? accountsWithLabel(accounts, payload.provider, payload.accountLabel)
        : [];
      const detectedOwner = sameLabel.length === 1 ? sameLabel[0]?.ownerMemberId : null;

      setPreview(payload);
      setAccountLabel(payload.accountLabel ?? targetAccount?.accountDisplayName ?? "");
      setOwnerMemberId(targetAccount?.ownerMemberId ?? detectedOwner ?? currentMemberId);
      setShowDetails(!payload.accountLabel);
    } catch {
      setError("Could not read this file right now.");
    } finally {
      setIsReading(false);
    }
  }

  useEffect(() => {
    if (initialFile && !initialFileRead.current) {
      initialFileRead.current = true;
      void readFile(initialFile);
    }
    // Only the file handed over when the sheet opens is read automatically.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  const matchingAccount = preview
    ? accountsWithLabel(accounts, preview.provider, accountLabel).find(
        (account) => account.ownerMemberId === ownerMemberId,
      ) ?? null
    : null;
  const ownerName = members.find((member) => member.id === ownerMemberId)?.displayName ?? "this member";
  const newTotal = preview?.holdings.reduce((sum, holding) => sum + (holding.marketValueIls ?? 0), 0) ?? 0;
  const previewKeys = new Set(
    preview?.holdings.map((holding) => holdingKey(holding.assetName, holding.securityId)),
  );
  const existingKeys = new Set(
    matchingAccount?.holdings.map((holding) => holdingKey(holding.assetName, holding.assetSymbol)),
  );
  const addedPositions = matchingAccount
    ? (preview?.holdings ?? [])
        .filter((holding) => !existingKeys.has(holdingKey(holding.assetName, holding.securityId)))
        .map((holding) => holding.assetName)
    : [];
  const removedPositions = matchingAccount
    ? matchingAccount.holdings
        .filter((holding) => !previewKeys.has(holdingKey(holding.assetName, holding.assetSymbol)))
        .map((holding) => holding.assetName)
    : [];
  const isOlderThanShown = Boolean(
    matchingAccount && preview?.snapshotDate && preview.snapshotDate < matchingAccount.snapshotDate,
  );
  const isSameDate = Boolean(
    matchingAccount && preview?.snapshotDate && preview.snapshotDate === matchingAccount.snapshotDate,
  );
  const pointsElsewhere = Boolean(
    preview && targetAccount && matchingAccount?.accountId !== targetAccount.accountId,
  );
  const canSaveToWorkspace = workspaceCurrency === "ILS";
  const canSave = Boolean(
    file && preview && ownerMemberId.trim() && accountLabel.trim() && canSaveToWorkspace && !isSaving,
  );

  async function handleSave() {
    if (!file || !preview) {
      return;
    }

    setIsSaving(true);
    setError(null);

    const label = accountLabel.trim();
    const formData = new FormData();
    formData.append("file", file);
    formData.append("ownerMemberId", ownerMemberId);
    formData.append("accountLabel", label);

    try {
      const response = await fetch("/api/investments", { method: "POST", body: formData });
      const payload = (await response.json().catch(() => ({}))) as InvestmentSaveResponse;
      const savedAccountId =
        accountsWithLabel(payload.accounts ?? [], preview.provider, label).find(
          (account) => account.ownerMemberId === ownerMemberId,
        )?.accountId
        ?? matchingAccount?.accountId
        ?? null;

      if (response.status === 409 || payload.status === "duplicate") {
        onSaved({
          accounts: payload.accounts ?? null,
          message: `${ownerName} · ${matchingAccount?.accountDisplayName ?? label} is already up to date with this file.`,
          tone: "warning",
          accountId: savedAccountId,
        });
        return;
      }

      if (!response.ok) {
        setError(payload.error ?? "Could not save this export.");
        return;
      }

      onSaved({
        accounts: payload.accounts ?? null,
        message: matchingAccount
          ? `Updated ${ownerName} · ${matchingAccount.accountDisplayName} to ${formatSnapshotDate(preview.snapshotDate)}.`
          : `Added ${ownerName} · ${label}.`,
        tone: "success",
        accountId: savedAccountId,
      });
    } catch {
      setError("Could not save this export right now.");
    } finally {
      setIsSaving(false);
    }
  }

  const title = targetAccount
    ? `Update ${targetAccount.accountDisplayName}`
    : "Add an export";

  return (
    <Sheet
      title={title}
      description={
        targetAccount
          ? `${targetAccount.ownerDisplayName ?? "Unassigned"} · ${targetAccount.sourceName ?? "Investment account"}`
          : "Excellence or bank portfolio export. We match it to the right account."
      }
      open={open}
      onClose={onClose}
      isDismissable={!isSaving}
      footer={
        preview ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={isSaving} className="max-sm:flex-1">
              Cancel
            </Button>
            <Button onClick={() => void handleSave()} disabled={!canSave} loading={isSaving} className="max-sm:flex-1">
              {isSaving ? "Saving…" : matchingAccount ? "Update account" : "Add account"}
            </Button>
          </>
        ) : null
      }
    >
      <div className="flex min-w-0 flex-col gap-4">
        <Dropzone
          accept=".xlsx,.csv"
          ariaLabel="Investment export"
          disabled={isSaving}
          isBusy={isReading}
          fileName={file?.name ?? null}
          title="Choose the latest export"
          description={
            file ? "Choose another file to replace it." : "Excel file from Excellence or your bank. Or drop it here."
          }
          onFileSelect={(nextFile) => void readFile(nextFile)}
          onReject={() => setError("Choose the Excel (.xlsx) or CSV export from Excellence or your bank.")}
        />

        {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}

        {preview ? (
          <>
            <section className="grid gap-1.5">
              <span className="text-xs font-medium uppercase tracking-[0.06em] text-caption">
                {matchingAccount ? "Update" : "New account"} · {INVESTMENT_PROVIDER_SOURCE_NAME[preview.provider]}
              </span>
              <h3 className="text-lg font-semibold text-primary [overflow-wrap:anywhere]" dir="auto">
                {ownerName} · {accountLabel.trim() || "Unnamed account"}
              </h3>
              <p className="text-sm text-muted">
                {matchingAccount
                  ? `${formatSnapshotDate(matchingAccount.snapshotDate)} → ${formatSnapshotDate(preview.snapshotDate)}`
                  : `Data from ${formatSnapshotDate(preview.snapshotDate)}`}
              </p>
            </section>

            <dl className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-3 rounded-xl border border-default bg-subtle/60 px-4 py-3.5">
              <div>
                <dt className="text-xs text-muted">Value</dt>
                <dd className="mt-0.5 font-semibold">
                  <MoneyAmount amount={newTotal} currency={workspaceCurrency} />
                </dd>
              </div>
              {matchingAccount ? (
                <div>
                  <dt className="text-xs text-muted">Change</dt>
                  <dd className="mt-0.5 font-semibold">
                    <MoneyAmount
                      amount={newTotal - matchingAccount.totalMarketValue}
                      currency={workspaceCurrency}
                      tone="auto"
                    />
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="text-xs text-muted">Positions</dt>
                <dd className="mt-0.5 font-semibold tabular-nums-lining">{preview.holdings.length}</dd>
              </div>
            </dl>

            {addedPositions.length > 0 || removedPositions.length > 0 ? (
              <ul className="grid gap-1.5 text-sm leading-relaxed text-muted">
                {addedPositions.length > 0 ? (
                  <li>
                    <strong className="font-semibold text-primary">New:</strong> {describePositions(addedPositions)}
                  </li>
                ) : null}
                {removedPositions.length > 0 ? (
                  <li>
                    <strong className="font-semibold text-primary">No longer held:</strong>{" "}
                    {describePositions(removedPositions)}
                  </li>
                ) : null}
              </ul>
            ) : matchingAccount ? (
              <p className="text-sm text-muted">Same positions as the current snapshot.</p>
            ) : null}

            {pointsElsewhere ? (
              <StatusBanner tone="warning" role="note">
                This file is for {accountLabel.trim() || "a different account"}, not{" "}
                {targetAccount?.accountDisplayName}. Saving will{" "}
                {matchingAccount ? `update ${matchingAccount.accountDisplayName}` : "add a new account"}.
              </StatusBanner>
            ) : null}
            {isOlderThanShown ? (
              <StatusBanner tone="warning" role="note">
                This export is older than the {formatSnapshotDate(matchingAccount?.snapshotDate ?? null)} data
                already shown. It will be kept, but the account keeps showing the newer data.
              </StatusBanner>
            ) : null}
            {isSameDate ? (
              <p className="text-sm text-muted">Replaces the export already saved for this date.</p>
            ) : null}
            {!canSaveToWorkspace ? (
              <StatusBanner tone="warning" role="note">
                This workspace uses {workspaceCurrency}. Saving investments is limited to ILS workspaces for now.
              </StatusBanner>
            ) : null}
            {preview.warnings.map((warning) => (
              <StatusBanner key={warning} tone="warning" role="note">{warning}</StatusBanner>
            ))}

            <details
              className={DISCLOSURE_CLASS}
              open={showDetails}
              onToggle={(event) => setShowDetails(event.currentTarget.open)}
            >
              <summary className={DISCLOSURE_SUMMARY_CLASS}>Owner and account</summary>
              <div className="grid gap-4 px-4 pb-4">
                <Field>
                  <FieldLabel htmlFor={ownerFieldId}>Owner</FieldLabel>
                  <Select
                    id={ownerFieldId}
                    value={ownerMemberId}
                    onChange={(event) => setOwnerMemberId(event.target.value)}
                    disabled={isSaving}
                  >
                    {members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.displayName}
                        {member.isActive ? "" : " (inactive)"}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor={labelFieldId}>Account label</FieldLabel>
                  <Input
                    id={labelFieldId}
                    value={accountLabel}
                    onChange={(event) => setAccountLabel(event.target.value)}
                    placeholder="134-607974"
                    disabled={isSaving}
                    aria-describedby={preview.accountLabel ? undefined : labelHintId}
                  />
                  {!preview.accountLabel ? (
                    <FieldDescription id={labelHintId}>
                      This file has no account number. Use the same label next time so it updates this account.
                    </FieldDescription>
                  ) : null}
                </Field>
              </div>
            </details>

            {preview.holdings.length > 0 ? (
              <details className={DISCLOSURE_CLASS}>
                <summary className={DISCLOSURE_SUMMARY_CLASS}>
                  Positions in this file ({preview.holdings.length})
                </summary>
                <div className="px-4 pb-4">
                  <InvestmentUpdatePreviewTable holdings={preview.holdings} workspaceCurrency={workspaceCurrency} />
                </div>
              </details>
            ) : null}

            {preview.activities.length > 0 ? (
              <p className="text-sm text-muted">
                Also includes {preview.activities.length} activity{" "}
                {preview.activities.length === 1 ? "row" : "rows"}, saved with this export.
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </Sheet>
  );
}
