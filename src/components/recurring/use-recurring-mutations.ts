"use client";

import { type Dispatch, type SetStateAction, useRef, useState } from "react";

import { formatMoneyDisplay } from "@/features/expenses/presentation";
import type {
  RecurringEntryItem,
  RecurringEntryVersionItem,
} from "@/features/recurring/types";
import { currentMonthString, monthLabel } from "@/features/recurring/utils";
import { formatMonthInputValue } from "@/features/reporting/presentation";

import {
  type CreateRuleState,
  initialCreateState,
  moneyFieldsChanged,
  type RecurringConfirm,
  type RuleFormState,
  todayMonthInputValue,
  type VersionFormState,
  versionReportsRangeLabel,
} from "./recurring-version-utils";

type PendingMutation =
  | "create-rule"
  | "save-rule"
  | "delete-rule"
  | "create-version"
  | "update-version"
  | "delete-version";

type RecurringMutationsInput = {
  selectedEntry: RecurringEntryItem | null;
  openingVersion: RecurringEntryVersionItem | null;
  currentVersion: RecurringEntryVersionItem | null;
  createState: CreateRuleState;
  setCreateState: Dispatch<SetStateAction<CreateRuleState>>;
  editState: RuleFormState | null;
  versionState: VersionFormState;
  editingVersionId: string | null;
  setEditingVersionId: Dispatch<SetStateAction<string | null>>;
  versionEditState: VersionFormState | null;
  setVersionEditState: Dispatch<SetStateAction<VersionFormState | null>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setMessage: Dispatch<SetStateAction<string | null>>;
  setConfirmDialog: Dispatch<SetStateAction<RecurringConfirm | null>>;
  setIsCreateModalOpen: Dispatch<SetStateAction<boolean>>;
  setIsEditModalOpen: Dispatch<SetStateAction<boolean>>;
  reloadPage: () => Promise<void>;
};

const JSON_HEADERS = { "Content-Type": "application/json" };

function sendJson(url: string, method: "POST" | "PATCH", body: unknown) {
  return fetch(url, { method, headers: JSON_HEADERS, body: JSON.stringify(body) });
}

export function useRecurringMutations(input: RecurringMutationsInput) {
  const {
    selectedEntry,
    openingVersion,
    currentVersion,
    createState,
    setCreateState,
    editState,
    versionState,
    editingVersionId,
    setEditingVersionId,
    versionEditState,
    setVersionEditState,
    setError,
    setMessage,
    setConfirmDialog,
    setIsCreateModalOpen,
    setIsEditModalOpen,
    reloadPage,
  } = input;
  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);
  const isMutationInFlight = useRef(false);

  async function runMutation(
    mutation: PendingMutation,
    sendRequest: () => Promise<Response>,
    fallbackError: string,
    onSuccess: () => Promise<void> | void,
  ) {
    if (isMutationInFlight.current) {
      return;
    }

    isMutationInFlight.current = true;
    setPendingMutation(mutation);
    setError(null);
    setMessage(null);

    try {
      const response = await sendRequest();

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        setError(payload.error ?? fallbackError);
        return;
      }

      await onSuccess();
    } catch {
      setError(fallbackError);
    } finally {
      isMutationInFlight.current = false;
      setPendingMutation(null);
    }
  }

  function createRule() {
    return runMutation(
      "create-rule",
      () =>
        sendJson("/api/recurring", "POST", {
          ...createState,
          personalOwnerMemberId: createState.personalOwnerMemberId || null,
          payerMemberId: createState.payerMemberId || null,
          receivedByMemberId: createState.receivedByMemberId || null,
          category: createState.category,
          categoryId: createState.categoryId || null,
          effectiveStartMonth: `${createState.effectiveStartMonth}-01`,
          amount: Number(createState.amount),
          recurrenceRule: "monthly",
        }),
      "Could not create the recurring entry.",
      async () => {
        await reloadPage();
        setCreateState((current) => ({
          ...initialCreateState,
          currency: current.currency,
        }));
        setMessage(
          createState.effectiveStartMonth <= todayMonthInputValue()
            ? `Rule saved. Reports include it through ${monthLabel(currentMonthString())}.`
            : `Rule saved. It will start in ${monthLabel(createState.effectiveStartMonth)}.`,
        );
        setIsCreateModalOpen(false);
      },
    );
  }

  function describeRuleSave(rule: RuleFormState) {
    const previousStartMonth = openingVersion
      ? formatMonthInputValue(openingVersion.effectiveStartMonth)
      : "";
    const startChanged = rule.startsMonth !== previousStartMonth;
    const amountChanged = Boolean(
      currentVersion &&
        moneyFieldsChanged(currentVersion, {
          amount: rule.amount,
          currency: rule.currency,
          normalizationMode: rule.normalizationMode,
        }),
    );

    return {
      startChanged,
      startMovedLater: startChanged && rule.startsMonth > previousStartMonth,
      amountChanged,
      amountTouchesHistory: Boolean(
        amountChanged &&
          currentVersion &&
          currentVersion.effectiveStartMonth <= currentMonthString(),
      ),
    };
  }

  function saveRule() {
    if (!selectedEntry || !editState) {
      return;
    }

    const { startChanged, amountChanged } = describeRuleSave(editState);

    return runMutation(
      "save-rule",
      () =>
        sendJson(`/api/recurring/${selectedEntry.id}`, "PATCH", {
          title: editState.title,
          eventKind: editState.eventKind,
          personalOwnerMemberId: editState.personalOwnerMemberId || null,
          payerMemberId: editState.payerMemberId || null,
          receivedByMemberId: editState.receivedByMemberId || null,
          classificationType: editState.classificationType,
          splitForSettlement: editState.splitForSettlement,
          category: editState.category,
          categoryId: editState.categoryId || null,
          active: editState.active,
          amountVaries: editState.amountVaries,
          effectiveStartMonth: `${editState.startsMonth}-01`,
          versionUpdate: amountChanged && currentVersion ? {
            versionId: currentVersion.id,
            amount: Number(editState.amount),
            currency: editState.currency,
            normalizationMode: editState.normalizationMode,
            notes: currentVersion.notes,
          } : undefined,
        }),
      "Could not update the recurring entry.",
      async () => {
        await reloadPage();
        setIsEditModalOpen(false);
        setMessage(
          !editState.active
            ? "Rule paused. Current and future months were removed from reports."
            : startChanged && amountChanged
              ? `Rule updated. It now starts in ${monthLabel(editState.startsMonth)}, and the amount is updated.`
              : startChanged
                ? `Rule updated. It now starts in ${monthLabel(editState.startsMonth)}.`
                : amountChanged
                  ? "Amount updated."
                  : "Rule updated.",
        );
      },
    );
  }

  function requestSaveRule() {
    if (!selectedEntry || !editState) {
      return;
    }

    const { startMovedLater, amountTouchesHistory } = describeRuleSave(editState);

    if (!startMovedLater && !amountTouchesHistory) {
      void saveRule();
      return;
    }

    const lines = [
      startMovedLater
        ? `Moving Starts later takes months before ${monthLabel(editState.startsMonth)} out of reports.`
        : null,
      amountTouchesHistory && currentVersion
        ? `The amount will update ${versionReportsRangeLabel(currentVersion)} in reports.`
        : null,
    ].filter((line): line is string => Boolean(line));

    openConfirmDialog({
      kind: "save-rule",
      title: startMovedLater && amountTouchesHistory
        ? "Update start and amount?"
        : startMovedLater
          ? "Move the start month?"
          : "Update this amount in reports?",
      description: lines.join(" "),
    });
  }

  function createVersion() {
    if (!selectedEntry) {
      return;
    }

    void runMutation(
      "create-version",
      () =>
        sendJson(`/api/recurring/${selectedEntry.id}/versions`, "POST", {
          ...versionState,
          effectiveStartMonth: `${versionState.effectiveStartMonth}-01`,
          amount: Number(versionState.amount),
          recurrenceRule: "monthly",
        }),
      "Could not create the future version.",
      async () => {
        await reloadPage();
        setMessage(
          `Amount change saved. From ${monthLabel(versionState.effectiveStartMonth)} onward, reports will use the new amount.`,
        );
      },
    );
  }

  function findEditingVersion() {
    return selectedEntry?.versions.find((candidate) => candidate.id === editingVersionId) ?? null;
  }

  function updateVersion() {
    const version = findEditingVersion();

    if (!selectedEntry || !version || !versionEditState) {
      return;
    }

    return runMutation(
      "update-version",
      () =>
        sendJson(`/api/recurring/${selectedEntry.id}/versions/${version.id}`, "PATCH", {
          amount: Number(versionEditState.amount),
          currency: versionEditState.currency,
          normalizationMode: versionEditState.normalizationMode,
          notes: version.notes,
        }),
      "Could not update that amount.",
      async () => {
        setEditingVersionId(null);
        setVersionEditState(null);
        await reloadPage();
        setMessage(`Amount updated for ${versionReportsRangeLabel(version)}.`);
      },
    );
  }

  function requestUpdateVersion() {
    const version = findEditingVersion();

    if (!version || !versionEditState) {
      return;
    }

    if (version.effectiveStartMonth > currentMonthString()) {
      void updateVersion();
      return;
    }

    openConfirmDialog({
      kind: "update-version",
      title: "Update this amount in reports?",
      description: `This will update ${versionReportsRangeLabel(version)} in reports.`,
    });
  }

  function deleteVersion(version: RecurringEntryVersionItem) {
    if (!selectedEntry) {
      return;
    }

    return runMutation(
      "delete-version",
      () => fetch(`/api/recurring/${selectedEntry.id}/versions/${version.id}`, { method: "DELETE" }),
      "Could not remove that amount change.",
      async () => {
        if (editingVersionId === version.id) {
          setEditingVersionId(null);
          setVersionEditState(null);
        }

        await reloadPage();
        setMessage(
          `Amount change removed. From ${monthLabel(version.effectiveStartMonth)} onward, reports use the previous amount.`,
        );
      },
    );
  }

  function requestDeleteVersion(version: RecurringEntryVersionItem) {
    openConfirmDialog({
      kind: "delete-version",
      versionId: version.id,
      title: "Remove this amount change?",
      description: `Remove the ${formatMoneyDisplay(version.amount, version.currency)} change from ${monthLabel(version.effectiveStartMonth)}? Reports will keep the previous amount.`,
    });
  }

  function deleteRule() {
    if (!selectedEntry) {
      return;
    }

    return runMutation(
      "delete-rule",
      () => fetch(`/api/recurring/${selectedEntry.id}`, { method: "DELETE" }),
      "Could not delete the recurring entry.",
      async () => {
        setIsEditModalOpen(false);
        await reloadPage();
        setMessage("Rule deleted.");
      },
    );
  }

  function runConfirmedMutation(dialog: RecurringConfirm) {
    if (dialog.kind === "save-rule") {
      return saveRule();
    }

    if (dialog.kind === "delete-rule") {
      return deleteRule();
    }

    if (dialog.kind === "update-version") {
      return updateVersion();
    }

    const version = selectedEntry?.versions.find((candidate) => candidate.id === dialog.versionId);
    return version ? deleteVersion(version) : undefined;
  }

  async function confirmDialogAction(dialog: RecurringConfirm) {
    if (isMutationInFlight.current) {
      return;
    }

    await runConfirmedMutation(dialog);
    setConfirmDialog((current) => (current === dialog ? null : current));
  }

  function openConfirmDialog(dialog: RecurringConfirm) {
    if (!isMutationInFlight.current) {
      setConfirmDialog(dialog);
    }
  }

  return {
    pending: {
      isAnyMutationPending: pendingMutation !== null,
      isSavingCreate: pendingMutation === "create-rule",
      isSavingEdit: pendingMutation === "save-rule",
      isDeleting: pendingMutation === "delete-rule",
      isSavingVersion: pendingMutation === "create-version",
      isSavingVersionEdit: pendingMutation === "update-version",
      isDeletingVersion: pendingMutation === "delete-version",
    },
    createRule: () => void createRule(),
    requestSaveRule,
    requestDeleteRule: () => openConfirmDialog({ kind: "delete-rule" }),
    createVersion,
    requestUpdateVersion,
    requestDeleteVersion,
    confirmDialogAction: (dialog: RecurringConfirm) => void confirmDialogAction(dialog),
  };
}
