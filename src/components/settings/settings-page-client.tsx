"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Card } from "@/components/ui/card";
import { StatusBanner } from "@/components/ui/status-banner";
import type {
  WorkspaceCategoryItem,
  WorkspaceInviteItem,
  WorkspaceMemberRole,
  WorkspaceMemberSettingsItem,
  WorkspaceSettingsSnapshot,
} from "@/features/workspaces/types";

import { ExpenseCategoriesCard } from "./expense-categories-card";
import { HouseholdMembersCard } from "./household-members-card";
import { IncomingInvitesCard } from "./incoming-invites-card";
import {
  buildCategoryDrafts,
  buildNameDrafts,
  buildRoleDrafts,
  type WorkspaceCategoriesResponse,
  type WorkspaceInvitesResponse,
  type WorkspaceMembersResponse,
  type WorkspaceSettingsResponse,
} from "./settings-drafts";
import { SharedSettlementsToggleCard } from "./shared-settlements-toggle-card";
import { WorkspaceCurrencyCard } from "./workspace-currency-card";

type SettingsPageClientProps = {
  currentMemberRole: WorkspaceMemberRole;
  initialSettings: WorkspaceSettingsSnapshot;
  initialMembers: WorkspaceMemberSettingsItem[];
  initialCategories: WorkspaceCategoryItem[];
  initialInvites: WorkspaceInviteItem[];
  initialIncomingInvites: WorkspaceInviteItem[];
};

type PendingMutation =
  | "currency"
  | "create-category"
  | "create-invite"
  | `category:${string}`
  | `invite:${string}`
  | `member:${string}`;

const JSON_HEADERS = { "Content-Type": "application/json" };

function sendJson(url: string, method: "POST" | "PATCH", body: unknown) {
  return fetch(url, { method, headers: JSON_HEADERS, body: JSON.stringify(body) });
}

function pendingIdFor(pendingMutation: PendingMutation | null, prefix: "category" | "invite" | "member") {
  return pendingMutation?.startsWith(`${prefix}:`) ? pendingMutation.slice(prefix.length + 1) : null;
}

export function SettingsPageClient({
  currentMemberRole,
  initialSettings,
  initialMembers,
  initialCategories,
  initialInvites,
  initialIncomingInvites,
}: SettingsPageClientProps) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [members, setMembers] = useState<WorkspaceMemberSettingsItem[]>(initialMembers);
  const [categories, setCategories] = useState<WorkspaceCategoryItem[]>(initialCategories);
  const [invites, setInvites] = useState<WorkspaceInviteItem[]>(initialInvites);
  const [incomingInvites, setIncomingInvites] = useState<WorkspaceInviteItem[]>(initialIncomingInvites);
  const [draftNames, setDraftNames] = useState<Record<string, string>>(() => buildNameDrafts(initialMembers));
  const [draftRoles, setDraftRoles] = useState<Record<string, WorkspaceMemberRole>>(
    () => buildRoleDrafts(initialMembers),
  );
  const [draftCategoryNames, setDraftCategoryNames] = useState<Record<string, string>>(
    () => buildCategoryDrafts(initialCategories),
  );
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [baseCurrencyDraft, setBaseCurrencyDraft] = useState(initialSettings.baseCurrency);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);
  const [joiningInviteId, setJoiningInviteId] = useState<string | null>(null);
  const [categoryPendingDeletion, setCategoryPendingDeletion] = useState<WorkspaceCategoryItem | null>(null);
  const isMutationInFlight = useRef(false);
  const canInvite = currentMemberRole === "owner";

  async function loadList<T>(url: string, fallbackError: string, apply: (payload: T) => void) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      const payload = (await response.json()) as T & { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? fallbackError);
      }

      apply(payload);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : fallbackError);
    }
  }

  function loadMembers() {
    return loadList<WorkspaceMembersResponse>("/api/workspace-members", "Could not load workspace members.", (payload) => {
      const nextMembers = payload.members ?? [];
      setMembers(nextMembers);
      setDraftNames(buildNameDrafts(nextMembers));
      setDraftRoles(buildRoleDrafts(nextMembers));
    });
  }

  function loadCategories() {
    return loadList<WorkspaceCategoriesResponse>("/api/workspace-categories", "Could not load workspace categories.", (payload) => {
      const nextCategories = payload.categories ?? [];
      setCategories(nextCategories);
      setDraftCategoryNames(buildCategoryDrafts(nextCategories));
    });
  }

  function loadInvites() {
    return loadList<WorkspaceInvitesResponse>("/api/workspace-invites", "Could not load workspace invites.", (payload) => {
      setInvites(payload.invites ?? []);
    });
  }

  async function runMutation<T>(
    mutation: PendingMutation,
    sendRequest: () => Promise<Response>,
    fallbackError: string,
    onSuccess: (payload: T) => Promise<void> | void,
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
      const payload = (await response.json().catch(() => ({}))) as T & { error?: string };

      if (!response.ok) {
        setError(payload.error ?? fallbackError);
        return;
      }

      await onSuccess(payload);
    } catch {
      setError(fallbackError);
    } finally {
      isMutationInFlight.current = false;
      setPendingMutation(null);
    }
  }

  function createInvite() {
    return runMutation("create-invite", () => sendJson("/api/workspace-invites", "POST", { email: inviteEmail }), "Could not send the invite.", async () => {
      setInviteEmail("");
      await loadInvites();
      setMessage("Invite saved. They can join after signing in with that email.");
    });
  }

  function revokeInvite(inviteId: string) {
    return runMutation(`invite:${inviteId}`, () => fetch(`/api/workspace-invites/${inviteId}`, { method: "DELETE" }), "Could not revoke the invite.", async () => {
      await loadInvites();
      setMessage("Invite revoked.");
    });
  }

  function respondToIncomingInvite(inviteId: string, action: "accept" | "decline") {
    return runMutation(`invite:${inviteId}`, () => fetch(`/api/workspace-invites/${inviteId}/${action}`, { method: "POST" }), `Could not ${action} the invite.`, () => {
      if (action === "accept") {
        setJoiningInviteId(inviteId);
        router.replace("/");
        router.refresh();
        return;
      }

      setIncomingInvites((current) => current.filter((invite) => invite.id !== inviteId));
      setMessage("Invite declined.");
    });
  }

  function createCategory() {
    return runMutation("create-category", () => sendJson("/api/workspace-categories", "POST", { name: newCategoryName }), "Could not create workspace category.", async () => {
      setNewCategoryName("");
      await loadCategories();
      setMessage("Workspace category saved.");
    });
  }

  function updateCategory(categoryId: string, name: string) {
    return runMutation(`category:${categoryId}`, () => sendJson(`/api/workspace-categories/${categoryId}`, "PATCH", { name }), "Could not update workspace category.", async () => {
      await loadCategories();
      setEditingCategoryId(null);
      setMessage("Workspace category updated.");
    });
  }

  function deleteCategory(categoryId: string) {
    return runMutation(`category:${categoryId}`, () => fetch(`/api/workspace-categories/${categoryId}`, { method: "DELETE" }), "Could not delete workspace category.", () => {
      setCategories((current) => current.filter((category) => category.id !== categoryId));
      setDraftCategoryNames((current) => {
        const next = { ...current };
        delete next[categoryId];
        return next;
      });
      setMessage("Workspace category removed.");
    });
  }

  async function confirmDeleteCategory() {
    const category = categoryPendingDeletion;
    if (!category || isMutationInFlight.current) return;

    await deleteCategory(category.id);
    setCategoryPendingDeletion((current) => (current?.id === category.id ? null : current));
  }

  function updateMember(
    memberId: string,
    input: { displayName?: string; isActive?: boolean; role?: WorkspaceMemberRole },
  ) {
    return runMutation(`member:${memberId}`, () => sendJson(`/api/workspace-members/${memberId}`, "PATCH", input), "Could not update workspace member.", async () => {
      await loadMembers();
      setMessage("Workspace member updated.");
    });
  }

  function saveBaseCurrency() {
    return runMutation<WorkspaceSettingsResponse>("currency", () => sendJson("/api/workspace-settings", "PATCH", { baseCurrency: baseCurrencyDraft }), "Could not update workspace base currency.", (payload) => {
      setSettings(payload);
      setBaseCurrencyDraft(payload.baseCurrency);
      setMessage("Workspace base currency updated.");
    });
  }

  const isAnyMutationPending = pendingMutation !== null || joiningInviteId !== null;
  const pendingCategoryId = pendingIdFor(pendingMutation, "category");
  const pendingInviteId = pendingMutation === "create-invite" ? "new" : pendingIdFor(pendingMutation, "invite") ?? joiningInviteId;
  const pendingMemberId = pendingIdFor(pendingMutation, "member");
  const activeMembers = members.filter((member) => member.isActive);
  const activeOwners = activeMembers.filter((member) => member.role === "owner");
  const settlementReady = activeMembers.length === 2;
  const normalizedBaseCurrencyDraft = baseCurrencyDraft.trim().toUpperCase();
  const isBaseCurrencyDraftValid = /^[A-Z]{3}$/.test(normalizedBaseCurrencyDraft);
  const summaryItems = [
    { label: "Workspace base currency", value: settings.baseCurrency },
    { label: "Active household members", value: activeMembers.length },
    { label: "Active owners", value: activeOwners.length },
    { label: "Settlement readiness", value: settlementReady ? "Ready" : "Not ready" },
    { label: "Defined categories", value: categories.length },
  ];

  return (
    <section className="flex flex-col gap-6">
      <Card>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
          {summaryItems.map((item) => (
            <div key={item.label} className="min-w-0 space-y-1">
              <dt className="text-xs font-medium text-muted">{item.label}</dt>
              <dd className="text-xl font-semibold tracking-[-0.02em] text-primary tabular-nums-lining">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}
      {message ? <StatusBanner tone="positive">{message}</StatusBanner> : null}

      <WorkspaceCurrencyCard
        settings={settings}
        baseCurrencyDraft={baseCurrencyDraft}
        setBaseCurrencyDraft={setBaseCurrencyDraft}
        normalizedBaseCurrencyDraft={normalizedBaseCurrencyDraft}
        isBaseCurrencyDraftValid={isBaseCurrencyDraftValid}
        isAnyMutationPending={isAnyMutationPending}
        isSavingBaseCurrency={pendingMutation === "currency"}
        onSaveBaseCurrency={() => void saveBaseCurrency()}
      />

      <ExpenseCategoriesCard
        categories={categories}
        newCategoryName={newCategoryName}
        setNewCategoryName={setNewCategoryName}
        isAnyMutationPending={isAnyMutationPending}
        isSavingCategory={pendingMutation === "create-category"}
        draftCategoryNames={draftCategoryNames}
        setDraftCategoryNames={setDraftCategoryNames}
        editingCategoryId={editingCategoryId}
        setEditingCategoryId={setEditingCategoryId}
        pendingCategoryId={pendingCategoryId}
        categoryPendingDeletion={categoryPendingDeletion}
        setCategoryPendingDeletion={setCategoryPendingDeletion}
        confirmDeleteCategory={() => void confirmDeleteCategory()}
        onCreateCategory={() => void createCategory()}
        onUpdateCategory={(categoryId, name) => void updateCategory(categoryId, name)}
      />

      <SharedSettlementsToggleCard
        members={members}
        activeMembers={activeMembers}
        activeOwners={activeOwners}
        settlementReady={settlementReady}
      />

      <IncomingInvitesCard
        incomingInvites={incomingInvites}
        pendingInviteId={pendingInviteId}
        isAnyMutationPending={isAnyMutationPending}
        onIncomingInvite={(inviteId, action) => void respondToIncomingInvite(inviteId, action)}
      />

      <HouseholdMembersCard
        canInvite={canInvite}
        inviteEmail={inviteEmail}
        setInviteEmail={setInviteEmail}
        isAnyMutationPending={isAnyMutationPending}
        pendingInviteId={pendingInviteId}
        invites={invites}
        members={members}
        activeMembers={activeMembers}
        activeOwners={activeOwners}
        draftNames={draftNames}
        setDraftNames={setDraftNames}
        draftRoles={draftRoles}
        setDraftRoles={setDraftRoles}
        pendingMemberId={pendingMemberId}
        onCreateInvite={() => void createInvite()}
        onRevokeInvite={(inviteId) => void revokeInvite(inviteId)}
        onUpdateMember={(memberId, input) => void updateMember(memberId, input)}
      />
    </section>
  );
}
