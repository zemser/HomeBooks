import type { Dispatch, SetStateAction } from "react";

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
import type { RecurringPageData } from "@/features/recurring/types";

import { type CreateRuleState, isForeignCurrency } from "./recurring-version-utils";

export function AddRecurringRuleModal({
  open,
  onClose,
  data,
  createState,
  setCreateState,
  isSaving,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  data: RecurringPageData | null;
  createState: CreateRuleState;
  setCreateState: Dispatch<SetStateAction<CreateRuleState>>;
  isSaving: boolean;
  onSave: () => void;
}) {
  const hasDefinedCategories = (data?.categories.length ?? 0) > 0;
  const createUsesForeignCurrency = isForeignCurrency(
    createState.currency,
    data?.workspaceCurrency,
  );
  const createClassificationOptions = classificationsForEventKind(
    createState.eventKind,
    CLASSIFICATION_TYPES,
  );

  return (
        <Modal
          open={open}
          onClose={onClose}
          title="Add recurring rule"
          description="Rent, salary, or anything that repeats every month. It will show in reports from the starting month on."
        >
        <article className="stack compact">
          <div className="stack compact">
            <label className="field">
              <span>Title</span>
              <input
                className="input"
                value={createState.title}
                onChange={(event) =>
                  setCreateState((current) => ({ ...current, title: event.target.value }))
                }
              />
            </label>

            <div className="inline-form">
              <label className="field">
                <span>Kind</span>
                <select
                  className="input"
                  value={createState.eventKind}
                  onChange={(event) => {
                    const eventKind = event.target.value as EventKind;
                    setCreateState((current) => ({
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
                    }));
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
                  value={createState.classificationType}
                  onChange={(event) => {
                    const classificationType = event.target
                      .value as (typeof CLASSIFICATION_TYPES)[number];
                    const nextAttribution = memberAttributionForClassificationType(
                      classificationType,
                      {
                        personalOwnerMemberId: createState.personalOwnerMemberId,
                        paidByMemberId: createState.payerMemberId,
                        receivedByMemberId: createState.receivedByMemberId,
                      },
                    );
                    setCreateState((current) => ({
                      ...current,
                      classificationType,
                      personalOwnerMemberId: nextAttribution.personalOwnerMemberId,
                      payerMemberId: nextAttribution.paidByMemberId,
                      receivedByMemberId: nextAttribution.receivedByMemberId,
                      splitForSettlement:
                        classificationType === "shared" ? current.splitForSettlement : false,
                    }));
                  }}
                >
                  {createClassificationOptions.map((type) => (
                    <option key={type} value={type}>
                      {formatClassificationTypeLabel(type)}
                    </option>
                  ))}
                </select>
              </label>

              <MemberAttributionFields
                classificationType={createState.classificationType}
                value={{
                  personalOwnerMemberId: createState.personalOwnerMemberId,
                  paidByMemberId: createState.payerMemberId,
                  receivedByMemberId: createState.receivedByMemberId,
                }}
                members={data?.members ?? []}
                onChange={(next) =>
                  setCreateState((current) => ({
                    ...current,
                    personalOwnerMemberId: next.personalOwnerMemberId,
                    payerMemberId: next.paidByMemberId,
                    receivedByMemberId: next.receivedByMemberId,
                  }))
                }
              />
              <SplitForSettlementField
                classificationType={createState.classificationType}
                value={createState.splitForSettlement}
                canSplit={(data?.members.length ?? 0) >= 2}
                onChange={(splitForSettlement) =>
                  setCreateState((current) => ({ ...current, splitForSettlement }))
                }
              />
            </div>

            <div className="inline-form">
              <label className="field">
                <span>Category</span>
                <CategorySelect
                  categories={data?.categoryCatalog ?? []}
                  categoryId={createState.categoryId}
                  categoryName={createState.category}
                  onChange={(categoryId, category) =>
                    setCreateState((current) => ({ ...current, category, categoryId }))
                  }
                  blankLabel="Uncategorized"
                />
              </label>

              <MonthPicker
                label="Starts"
                value={createState.effectiveStartMonth}
                onChange={(value) =>
                  setCreateState((current) => ({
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
                  value={createState.amount}
                  onChange={(event) =>
                    setCreateState((current) => ({ ...current, amount: event.target.value }))
                  }
                />
              </label>

              <label className="field">
                <span>Currency</span>
                <CurrencyInput
                  value={createState.currency}
                  workspaceCurrency={data?.workspaceCurrency ?? createState.currency}
                  onChange={(currency) =>
                    setCreateState((current) => ({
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
            <p className="field-hint">Included in reports from this month onward.</p>

            {!hasDefinedCategories ? (
              <p className="helper-text">
                Add categories in settings before assigning one to recurring rules.
              </p>
            ) : null}

            {createUsesForeignCurrency ? (
              <NormalizationModeSelect
                policy={data?.fxPolicy}
                value={createState.normalizationMode}
                onChange={(normalizationMode) =>
                  setCreateState((current) => ({ ...current, normalizationMode }))
                }
              />
            ) : null}

            <button
              className="button"
              type="button"
              disabled={isSaving}
              onClick={onSave}
            >
              {isSaving ? "Saving..." : "Save rule"}
            </button>
          </div>
        </article>
        </Modal>
  );
}
