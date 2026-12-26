"use client";

import { useState, useTransition } from "react";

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
  type WorkspaceCategoryMutationResponse,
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

export function SettingsPageClient({
  currentMemberRole,
  initialSettings,
  initialMembers,
  initialCategories,
  initialInvites,
  initialIncomingInvites,
}: SettingsPageClientProps) {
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
  const [pendingMemberId, setPendingMemberId] = useState<string | null>(null);
  const [pendingInviteId, setPendingInviteId] = useState<string | null>(null);
  const [pendingCategoryId, setPendingCategoryId] = useState<string | null>(null);
  const [categoryPendingDeletion, setCategoryPendingDeletion] = useState<WorkspaceCategoryItem | null>(null);
  const [isSavingBaseCurrency, setIsSavingBaseCurrency] = useState(false);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const canInvite = currentMemberRole === "owner";

  async function loadMembers() {
    setError(null);

    try {
      const response = await fetch("/api/workspace-members");
      const payload = (await response.json()) as WorkspaceMembersResponse;

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not load workspace members.");
      }

      const nextMembers = payload.members ?? [];
      setMembers(nextMembers);
      setDraftNames(buildNameDrafts(nextMembers));
      setDraftRoles(buildRoleDrafts(nextMembers));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load workspace members.",
      );
    }
  }

  async function loadCategories() {
    setError(null);

    try {
      const response = await fetch("/api/workspace-categories", { cache: "no-store" });
      const payload = (await response.json()) as WorkspaceCategoriesResponse;

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not load workspace categories.");
      }

      const nextCategories = payload.categories ?? [];
      setCategories(nextCategories);
      setDraftCategoryNames(buildCategoryDrafts(nextCategories));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load workspace categories.",
      );
    }
  }

  async function loadInvites() {
    setError(null);

    try {
      const response = await fetch("/api/workspace-invites");
      const payload = (await response.json()) as WorkspaceInvitesResponse;

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not load workspace invites.");
      }

      setInvites(payload.invites ?? []);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not load workspace invites.",
      );
    }
  }

  async function handleCreateInvite() {
    setError(null);
    setMessage(null);
    setPendingInviteId("new");

    const response = await fetch("/api/workspace-invites", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: inviteEmail,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    setPendingInviteId(null);

    if (!response.ok) {
      setError(payload.error ?? "Could not send the invite.");
      return;
    }

    setInviteEmail("");
    await loadInvites();
    setMessage("Invite saved. They can join after signing in with that email.");
  }

  async function handleRevokeInvite(inviteId: string) {
    setError(null);
    setMessage(null);
    setPendingInviteId(inviteId);

    const response = await fetch(`/api/workspace-invites/${inviteId}`, {
      method: "DELETE",
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    setPendingInviteId(null);

    if (!response.ok) {
      setError(payload.error ?? "Could not revoke the invite.");
      return;
    }

    await loadInvites();
    setMessage("Invite revoked.");
  }

  async function handleIncomingInvite(inviteId: string, action: "accept" | "decline") {
    setError(null);
    setMessage(null);
    setPendingInviteId(inviteId);

    const response = await fetch(`/api/workspace-invites/${inviteId}/${action}`, {
      method: "POST",
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    setPendingInviteId(null);

    if (!response.ok) {
      setError(payload.error ?? `Could not ${action} the invite.`);
      return;
    }

    if (action === "accept") {
      window.location.assign("/");
      return;
    }

    setIncomingInvites((current) => current.filter((invite) => invite.id !== inviteId));
    setMessage("Invite declined.");
  }

  async function handleCreateCategory() {
    setError(null);
    setMessage(null);
    setIsSavingCategory(true);

    const response = await fetch("/api/workspace-categories", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: newCategoryName,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    setIsSavingCategory(false);

    if (!response.ok) {
      setError(payload.error ?? "Could not create workspace category.");
      return;
    }

    setNewCategoryName("");
    await loadCategories();
    setMessage("Workspace category saved.");
  }

  async function handleUpdateCategory(categoryId: string, name: string) {
    setError(null);
    setMessage(null);
    setPendingCategoryId(categoryId);

    const response = await fetch(`/api/workspace-categories/${categoryId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as WorkspaceCategoryMutationResponse;

    setPendingCategoryId(null);

    if (!response.ok) {
      setError(payload.error ?? "Could not update workspace category.");
      return;
    }

    await loadCategories();
    setEditingCategoryId(null);
    setMessage("Workspace category updated.");
  }

  async function handleDeleteCategory(categoryId: string) {
    setError(null);
    setMessage(null);
    setPendingCategoryId(categoryId);

    try {
      const response = await fetch(`/api/workspace-categories/${categoryId}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as WorkspaceCategoryMutationResponse;

      if (!response.ok) {
        setError(payload.error ?? "Could not delete workspace category.");
        return;
      }

      setCategories((current) => current.filter((category) => category.id !== categoryId));
      setDraftCategoryNames((current) => {
        const next = { ...current };
        delete next[categoryId];
        return next;
      });
      setMessage("Workspace category removed.");
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete workspace category.",
      );
    } finally {
      setPendingCategoryId(null);
    }
  }

  function confirmDeleteCategory() {
    if (!categoryPendingDeletion) return;

    const category = categoryPendingDeletion;
    setCategoryPendingDeletion(null);
    void handleDeleteCategory(category.id);
  }

  async function handleUpdateMember(
    memberId: string,
    input: { displayName?: string; isActive?: boolean; role?: WorkspaceMemberRole },
  ) {
    setError(null);
    setMessage(null);
    setPendingMemberId(memberId);

    const response = await fetch(`/api/workspace-members/${memberId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(input),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    setPendingMemberId(null);

    if (!response.ok) {
      setError(payload.error ?? "Could not update workspace member.");
      return;
    }

    await loadMembers();
    setMessage("Workspace member updated.");
  }

  async function handleSaveBaseCurrency() {
    setError(null);
    setMessage(null);
    setIsSavingBaseCurrency(true);

    const response = await fetch("/api/workspace-settings", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        baseCurrency: baseCurrencyDraft,
      }),
    });
    const payload = (await response.json().catch(() => ({}))) as WorkspaceSettingsResponse;

    setIsSavingBaseCurrency(false);

    if (!response.ok) {
      setError(payload.error ?? "Could not update workspace base currency.");
      return;
    }

    setSettings(payload);
    setBaseCurrencyDraft(payload.baseCurrency);
    setMessage("Workspace base currency updated.");
  }

  const activeMembers = members.filter((member) => member.isActive);
  const activeOwners = activeMembers.filter((member) => member.role === "owner");
  const settlementReady = activeMembers.length === 2;
  const normalizedBaseCurrencyDraft = baseCurrencyDraft.trim().toUpperCase();
  const isBaseCurrencyDraftValid = /^[A-Z]{3}$/.test(normalizedBaseCurrencyDraft);

  return (
    <section className="stack">
      <article className="card">
        <div className="summary-strip">
          <div>
            <strong>{settings.baseCurrency}</strong>
            <span>Workspace base currency</span>
          </div>
          <div>
            <strong>{activeMembers.length}</strong>
            <span>Active household members</span>
          </div>
          <div>
            <strong>{activeOwners.length}</strong>
            <span>Active owners</span>
          </div>
          <div>
            <strong>{settlementReady ? "Ready" : "Not ready"}</strong>
            <span>Settlement readiness</span>
          </div>
          <div>
            <strong>{categories.length}</strong>
            <span>Defined categories</span>
          </div>
        </div>
      </article>

      {error ? <p className="status error">{error}</p> : null}
      {message ? <p className="status">{message}</p> : null}

      <WorkspaceCurrencyCard
        settings={settings}
        baseCurrencyDraft={baseCurrencyDraft}
        setBaseCurrencyDraft={setBaseCurrencyDraft}
        normalizedBaseCurrencyDraft={normalizedBaseCurrencyDraft}
        isBaseCurrencyDraftValid={isBaseCurrencyDraftValid}
        isSaving={isSaving}
        isSavingBaseCurrency={isSavingBaseCurrency}
        onSaveBaseCurrency={() => startSaving(() => { void handleSaveBaseCurrency(); })}
      />

      <ExpenseCategoriesCard
        categories={categories}
        newCategoryName={newCategoryName}
        setNewCategoryName={setNewCategoryName}
        isSaving={isSaving}
        isSavingCategory={isSavingCategory}
        draftCategoryNames={draftCategoryNames}
        setDraftCategoryNames={setDraftCategoryNames}
        editingCategoryId={editingCategoryId}
        setEditingCategoryId={setEditingCategoryId}
        pendingCategoryId={pendingCategoryId}
        categoryPendingDeletion={categoryPendingDeletion}
        setCategoryPendingDeletion={setCategoryPendingDeletion}
        confirmDeleteCategory={confirmDeleteCategory}
        onCreateCategory={() => startSaving(() => { void handleCreateCategory(); })}
        onUpdateCategory={(categoryId, name) => startSaving(() => { void handleUpdateCategory(categoryId, name); })}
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
        onIncomingInvite={(inviteId, action) => startSaving(() => { void handleIncomingInvite(inviteId, action); })}
      />

      <HouseholdMembersCard
        canInvite={canInvite}
        inviteEmail={inviteEmail}
        setInviteEmail={setInviteEmail}
        isSaving={isSaving}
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
        onCreateInvite={() => startSaving(() => { void handleCreateInvite(); })}
        onRevokeInvite={(inviteId) => startSaving(() => { void handleRevokeInvite(inviteId); })}
        onUpdateMember={(memberId, input) => startSaving(() => { void handleUpdateMember(memberId, input); })}
      />
    </section>
  );
}
