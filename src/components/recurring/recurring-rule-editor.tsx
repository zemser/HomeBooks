import type { Dispatch, ReactNode, SetStateAction } from "react";

import { MonthPicker } from "@/components/dates/month-picker";
import {
  MemberAttributionFields,
  memberAttributionForClassificationType,
  SplitForSettlementField,
} from "@/components/expenses/member-attribution-fields";
import { NormalizationModeSelect } from "@/components/recurring/normalization-mode-select";
import { CurrencyInput } from "@/components/shared/currency-input";
import { Modal } from "@/components/shared/modal";
import { CategorySelect } from "@/components/workspaces/category-select";
import { CLASSIFICATION_TYPES } from "@/features/expenses/constants";
import { classificationsForEventKind } from "@/features/expenses/payer";
import { formatClassificationTypeLabel } from "@/features/expenses/presentation";
import { EVENT_KINDS, type EventKind } from "@/features/recurring/constants";
import type {
  RecurringEntryItem,
  RecurringEntryVersionItem,
  RecurringPageData,
} from "@/features/recurring/types";
import { monthLabel } from "@/features/recurring/utils";

import {
  isForeignCurrency,
  nextMonthInputValue,
  type RuleFormState,
  type VersionFormState,
} from "./recurring-version-utils";

export function RecurringRuleEditor({
  open,
  onClose,
  data,
  selectedEntry,
  editState,
  setEditState,
  versionState,
  setVersionState,
  error,
  currentVersion,
  nextAmountVersion,
  latestAllowedStartMonth,
  isSavingEdit,
  isDeleting,
  isSavingVersion,
  onSave,
  onDelete,
  onCreateVersion,
  children,
}: {
  open: boolean;
  onClose: () => void;
  data: RecurringPageData | null;
  selectedEntry: RecurringEntryItem | null;
  editState: RuleFormState | null;
  setEditState: Dispatch<SetStateAction<RuleFormState | null>>;
  versionState: VersionFormState;
  setVersionState: Dispatch<SetStateAction<VersionFormState>>;
  error: string | null;
  currentVersion: RecurringEntryVersionItem | null;
  nextAmountVersion: RecurringEntryVersionItem | null;
  latestAllowedStartMonth: string | undefined;
  isSavingEdit: boolean;
  isDeleting: boolean;
  isSavingVersion: boolean;
  onSave: () => void;
  onDelete: () => void;
  onCreateVersion: () => void;
  children?: ReactNode;
}) {
  const editUsesForeignCurrency = isForeignCurrency(
    editState?.currency ?? "",
    data?.workspaceCurrency,
  );
  const versionUsesForeignCurrency = isForeignCurrency(
    versionState.currency,
    data?.workspaceCurrency,
  );
  const editClassificationOptions = editState
    ? classificationsForEventKind(editState.eventKind, CLASSIFICATION_TYPES)
    : [];

  return (
        <Modal
          open={open}
          onClose={onClose}
          size="wide"
          title={selectedEntry ? `Edit ${selectedEntry.title}` : "Edit recurring rule"}
          description="Change the name, start month, or amount. To raise it later, add that below."
        >
        <article className="stack compact">
          {error ? <p className="status error" role="alert">{error}</p> : null}
          {!selectedEntry || !editState ? (
            <p className="empty-state">Select a recurring rule to edit it.</p>
          ) : (
            <div className="stack">
              <div className="stack compact">
                <p className="muted-text">
                  Pause the rule to take it out of reports without deleting it.
                </p>
                <label className="field">
                  <span>Title</span>
                  <input
                    className="input"
                    value={editState.title}
                    onChange={(event) =>
                      setEditState((current) =>
                        current ? { ...current, title: event.target.value } : current,
                      )
                    }
                  />
                </label>

                <div className="inline-form">
                  <label className="field">
                    <span>Kind</span>
                    <select
                      className="input"
                      value={editState.eventKind}
                      onChange={(event) => {
                        const eventKind = event.target.value as EventKind;
                        setEditState((current) =>
                          current
                            ? {
                                ...current,
                                eventKind,
                                classificationType:
                                  eventKind === "income"
                                    ? "income"
                                    : current.classificationType === "income"
                                      ? "shared"
                                      : current.classificationType,
                                personalOwnerMemberId:
                                  eventKind === "income" ? "" : current.personalOwnerMemberId,
                                payerMemberId:
                                  eventKind === "income" ? "" : current.payerMemberId,
                                receivedByMemberId:
                                  eventKind === "income" ? current.receivedByMemberId : "",
                                splitForSettlement:
                                  eventKind === "income" ? false : current.splitForSettlement,
                              }
                            : current,
                        );
                      }}
                    >
                      {EVENT_KINDS.map((kind) => (
                        <option key={kind} value={kind}>
                          {kind}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    <span>Classification</span>
                    <select
                      className="input"
                      value={editState.classificationType}
                      onChange={(event) => {
                        const classificationType = event.target
                          .value as (typeof CLASSIFICATION_TYPES)[number];
                        setEditState((current) => {
                          if (!current) {
                            return current;
                          }
                          const nextAttribution = memberAttributionForClassificationType(
                            classificationType,
                            {
                              personalOwnerMemberId: current.personalOwnerMemberId,
                              paidByMemberId: current.payerMemberId,
                              receivedByMemberId: current.receivedByMemberId,
                            },
                          );
                          return {
                            ...current,
                            classificationType,
                            personalOwnerMemberId: nextAttribution.personalOwnerMemberId,
                            payerMemberId: nextAttribution.paidByMemberId,
                            receivedByMemberId: nextAttribution.receivedByMemberId,
                            splitForSettlement:
                              classificationType === "shared" ? current.splitForSettlement : false,
                          };
                        });
                      }}
                    >
                      {editClassificationOptions.map((type) => (
                        <option key={type} value={type}>
                          {formatClassificationTypeLabel(type)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <MemberAttributionFields
                    classificationType={editState.classificationType}
                    value={{
                      personalOwnerMemberId: editState.personalOwnerMemberId,
                      paidByMemberId: editState.payerMemberId,
                      receivedByMemberId: editState.receivedByMemberId,
                    }}
                    members={data?.members ?? []}
                    onChange={(next) =>
                      setEditState((current) =>
                        current
                          ? {
                              ...current,
                              personalOwnerMemberId: next.personalOwnerMemberId,
                              payerMemberId: next.paidByMemberId,
                              receivedByMemberId: next.receivedByMemberId,
                            }
                          : current,
                      )
                    }
                  />
                  <SplitForSettlementField
                    classificationType={editState.classificationType}
                    value={editState.splitForSettlement}
                    canSplit={(data?.members.length ?? 0) >= 2}
                    warnWhenLeavingShared={selectedEntry?.classificationType === "shared"}
                    onChange={(splitForSettlement) =>
                      setEditState((current) =>
                        current ? { ...current, splitForSettlement } : current,
                      )
                    }
                  />
                </div>

                <div className="inline-form">
                  <label className="field">
                    <span>Category</span>
                    <CategorySelect
                      categories={data?.categoryCatalog ?? []}
                      categoryId={editState.categoryId}
                      categoryName={editState.category}
                      onChange={(categoryId, category) =>
                        setEditState((current) =>
                          current ? { ...current, category, categoryId } : current,
                        )
                      }
                      blankLabel="Uncategorized"
                    />
                  </label>

                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={editState.active}
                      onChange={(event) =>
                        setEditState((current) =>
                          current ? { ...current, active: event.target.checked } : current,
                        )
                      }
                    />
                    <span>Rule is active in reports</span>
                  </label>
                </div>

                <div className="inline-form">
                  <MonthPicker
                    label="Starts"
                    max={latestAllowedStartMonth}
                    value={editState.startsMonth}
                    onChange={(value) =>
                      setEditState((current) =>
                        current ? { ...current, startsMonth: value } : current,
                      )
                    }
                  />
                  <label className="field">
                    <span>Amount</span>
                    <input
                      className="input"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={editState.amount}
                      onChange={(event) =>
                        setEditState((current) =>
                          current ? { ...current, amount: event.target.value } : current,
                        )
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Currency</span>
                    <CurrencyInput
                      value={editState.currency}
                      workspaceCurrency={data?.workspaceCurrency ?? editState.currency}
                      onChange={(currency) =>
                        setEditState((current) =>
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
                </div>
                {editUsesForeignCurrency ? (
                  <NormalizationModeSelect
                policy={data?.fxPolicy}
                    value={editState.normalizationMode}
                    onChange={(normalizationMode) =>
                      setEditState((current) =>
                        current ? { ...current, normalizationMode } : current,
                      )
                    }
                  />
                ) : null}
                <p className="helper-text">
                  {currentVersion && selectedEntry.versions.length > 1
                    ? `Amount is what reports use from ${monthLabel(currentVersion.effectiveStartMonth)}. Earlier months stay in the timeline below.`
                    : "Change Starts if this began in a different month. Change Amount if the number was wrong."}
                  {nextAmountVersion
                    ? ` Starts has to stay before ${monthLabel(nextAmountVersion.effectiveStartMonth)}.`
                    : ""}
                </p>

                <div className="action-row">
                  <button
                    className="button"
                    type="button"
                    disabled={isSavingEdit}
                    onClick={onSave}
                  >
                    {isSavingEdit ? "Saving..." : "Save rule"}
                  </button>
                  <button
                    className="button button-danger"
                    type="button"
                    disabled={isDeleting}
                    onClick={onDelete}
                  >
                    {isDeleting ? "Deleting..." : "Delete rule"}
                  </button>
                </div>
              </div>

              <details className="disclosure">
                <summary>Change amount from a later month</summary>
                <div className="stack compact">
                  <p className="muted-text">
                    Rent going up in January? Keep the old amount through December, then start
                    the new amount from January. Past months stay as they were.
                  </p>
                <div className="inline-form">
                  <MonthPicker
                    label="New amount starts"
                    min={nextMonthInputValue()}
                    value={versionState.effectiveStartMonth}
                    onChange={(value) =>
                      setVersionState((current) => ({
                        ...current,
                        effectiveStartMonth: value,
                      }))
                    }
                  />
                  <label className="field">
                    <span>Amount</span>
                    <input
                      className="input"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={versionState.amount}
                      onChange={(event) =>
                        setVersionState((current) => ({
                          ...current,
                          amount: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Currency</span>
                    <CurrencyInput
                      value={versionState.currency}
                      workspaceCurrency={data?.workspaceCurrency ?? versionState.currency}
                      onChange={(currency) =>
                        setVersionState((current) => ({
                          ...current,
                          currency,
                          normalizationMode:
                            currency === data?.workspaceCurrency
                              ? "none"
                              : current.normalizationMode,
                        }))
                      }
                    />
                  </label>
                </div>

                {versionUsesForeignCurrency ? (
                  <NormalizationModeSelect
                policy={data?.fxPolicy}
                    value={versionState.normalizationMode}
                    onChange={(normalizationMode) =>
                      setVersionState((current) => ({ ...current, normalizationMode }))
                    }
                  />
                ) : null}

                <button
                  className="button"
                  type="button"
                  disabled={isSavingVersion}
                  onClick={onCreateVersion}
                >
                  {isSavingVersion ? "Saving..." : "Save amount change"}
                </button>
                </div>
              </details>

              {children}
            </div>
          )}
        </article>
        </Modal>
  );
}
