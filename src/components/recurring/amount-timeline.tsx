import type { Dispatch, SetStateAction } from "react";

import { NormalizationModeSelect } from "@/components/recurring/normalization-mode-select";
import { CurrencyInput } from "@/components/shared/currency-input";
import { formatMoneyDisplay } from "@/features/expenses/presentation";
import type {
  RecurringEntryItem,
  RecurringEntryVersionItem,
  RecurringPageData,
} from "@/features/recurring/types";
import { monthLabel } from "@/features/recurring/utils";

import {
  canEditHistoryAmount,
  canRemoveAmountChange,
  isForeignCurrency,
  type VersionFormState,
  versionsByStart,
  versionToFormState,
} from "./recurring-version-utils";

export function AmountTimeline({
  entry,
  data,
  editingVersionId,
  setEditingVersionId,
  versionEditState,
  setVersionEditState,
  isSavingVersionEdit,
  isDeletingVersion,
  onUpdateVersion,
  onDeleteVersion,
}: {
  entry: RecurringEntryItem;
  data: RecurringPageData | null;
  editingVersionId: string | null;
  setEditingVersionId: Dispatch<SetStateAction<string | null>>;
  versionEditState: VersionFormState | null;
  setVersionEditState: Dispatch<SetStateAction<VersionFormState | null>>;
  isSavingVersionEdit: boolean;
  isDeletingVersion: boolean;
  onUpdateVersion: () => void;
  onDeleteVersion: (version: RecurringEntryVersionItem) => void;
}) {
  const versionEditUsesForeignCurrency = isForeignCurrency(
    versionEditState?.currency ?? "",
    data?.workspaceCurrency,
  );

  if (entry.versions.length <= 1) {
    return null;
  }

  return (
                <div className="stack compact">
                  <h3>Amount timeline</h3>
                  <p className="muted-text">
                    The amount on the form is the current period. Edit an earlier or later
                    row only to fix a typo.
                  </p>
                  {versionEditState && editingVersionId ? (
                    <div className="stack compact">
                      <p className="helper-text">
                        Editing {monthLabel(versionEditState.effectiveStartMonth)}.
                      </p>
                      <div className="inline-form">
                        <label className="field">
                          <span>Amount</span>
                          <input
                            className="input"
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={versionEditState.amount}
                            onChange={(event) =>
                              setVersionEditState((current) =>
                                current ? { ...current, amount: event.target.value } : current,
                              )
                            }
                          />
                        </label>
                        <label className="field">
                          <span>Currency</span>
                          <CurrencyInput
                            value={versionEditState.currency}
                            workspaceCurrency={
                              data?.workspaceCurrency ?? versionEditState.currency
                            }
                            onChange={(currency) =>
                              setVersionEditState((current) =>
                                current
                                  ? {
                                      ...current,
                                      currency,
                                      normalizationMode:
                                        currency === data?.workspaceCurrency
                                          ? "none"
                                          : current.normalizationMode,
                                    }
                                  : current,
                              )
                            }
                          />
                        </label>
                        {versionEditUsesForeignCurrency ? (
                          <NormalizationModeSelect
                policy={data?.fxPolicy}
                            value={versionEditState.normalizationMode}
                            onChange={(normalizationMode) =>
                              setVersionEditState((current) =>
                                current ? { ...current, normalizationMode } : current,
                              )
                            }
                          />
                        ) : null}
                      </div>
                      <div className="action-row">
                        <button
                          className="button"
                          type="button"
                          disabled={isSavingVersionEdit}
                          onClick={onUpdateVersion}
                        >
                          {isSavingVersionEdit ? "Saving..." : "Save amount"}
                        </button>
                        <button
                          className="link-button"
                          type="button"
                          onClick={() => {
                            setEditingVersionId(null);
                            setVersionEditState(null);
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>From</th>
                          <th>Until</th>
                          <th>Amount</th>
                          <th> </th>
                        </tr>
                      </thead>
                      <tbody>
                        {versionsByStart(entry).map((version) => (
                          <tr
                            className={
                              entry.currentVersion?.id === version.id
                                ? "table-row-active"
                                : ""
                            }
                            key={version.id}
                          >
                            <td>{monthLabel(version.effectiveStartMonth)}</td>
                            <td>
                              {version.effectiveEndMonth
                                ? monthLabel(version.effectiveEndMonth)
                                : "Ongoing"}
                            </td>
                            <td>{formatMoneyDisplay(version.amount, version.currency)}</td>
                            <td>
                              <div className="action-row">
                                {canEditHistoryAmount(entry, version) ? (
                                  <button
                                    className="link-button"
                                    type="button"
                                    onClick={() => {
                                      setEditingVersionId(version.id);
                                      setVersionEditState(
                                        versionToFormState(
                                          version,
                                          data?.workspaceCurrency ?? version.currency,
                                        ),
                                      );
                                    }}
                                  >
                                    Edit
                                  </button>
                                ) : (
                                  <span className="table-note">Current</span>
                                )}
                                {canRemoveAmountChange(entry, version) ? (
                                  <button
                                    className="link-button"
                                    type="button"
                                    disabled={isDeletingVersion}
                                    onClick={() => onDeleteVersion(version)}
                                  >
                                    Remove
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
  );
}
