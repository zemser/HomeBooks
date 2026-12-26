"use client";

import type {
  WorkspaceInviteItem,
  WorkspaceMemberRole,
  WorkspaceMemberSettingsItem,
} from "@/features/workspaces/types";

type MemberUpdate = { displayName?: string; isActive?: boolean; role?: WorkspaceMemberRole };

export function HouseholdMembersCard({
  canInvite,
  inviteEmail,
  setInviteEmail,
  isSaving,
  pendingInviteId,
  invites,
  members,
  activeMembers,
  activeOwners,
  draftNames,
  setDraftNames,
  draftRoles,
  setDraftRoles,
  pendingMemberId,
  onCreateInvite,
  onRevokeInvite,
  onUpdateMember,
}: {
  canInvite: boolean;
  inviteEmail: string;
  setInviteEmail: (next: string) => void;
  isSaving: boolean;
  pendingInviteId: string | null;
  invites: WorkspaceInviteItem[];
  members: WorkspaceMemberSettingsItem[];
  activeMembers: WorkspaceMemberSettingsItem[];
  activeOwners: WorkspaceMemberSettingsItem[];
  draftNames: Record<string, string>;
  setDraftNames: (update: (current: Record<string, string>) => Record<string, string>) => void;
  draftRoles: Record<string, WorkspaceMemberRole>;
  setDraftRoles: (
    update: (current: Record<string, WorkspaceMemberRole>) => Record<string, WorkspaceMemberRole>,
  ) => void;
  pendingMemberId: string | null;
  onCreateInvite: () => void;
  onRevokeInvite: (inviteId: string) => void;
  onUpdateMember: (memberId: string, input: MemberUpdate) => void;
}) {
  return (
    <article className="card stack compact">
      <div className="page-actions">
        <div>
          <h2>Household members</h2>
          <p className="muted-text">
            Invite someone with their email. They join after signing in with that same
            address. No email is sent from the app.
          </p>
        </div>
      </div>

      {canInvite ? (
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            onCreateInvite();
          }}
        >
          <label className="field">
            <span>Invite email</span>
            <input
              autoCapitalize="none"
              autoComplete="email"
              className="input"
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="alex@example.com"
              type="email"
              value={inviteEmail}
            />
          </label>
          <div className="field">
            <span>&nbsp;</span>
            <button
              className="button"
              disabled={isSaving || pendingInviteId === "new"}
              type="submit"
            >
              {pendingInviteId === "new" ? "Saving..." : "Invite"}
            </button>
          </div>
        </form>
      ) : (
        <p className="muted-text">Ask an owner if you want to invite someone else.</p>
      )}

      {invites.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Pending invite</th>
                <th>Invited by</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {invites.map((invite) => (
                <tr key={invite.id}>
                  <td>
                    <strong>{invite.invitedEmail}</strong>
                    <div className="table-note">Waiting for them to sign in and join</div>
                  </td>
                  <td>{invite.invitedByDisplayName}</td>
                  <td>
                    {canInvite ? (
                      <button
                        className="button button-secondary"
                        disabled={pendingInviteId === invite.id}
                        onClick={() =>
                          onRevokeInvite(invite.id)
                        }
                        type="button"
                      >
                        {pendingInviteId === invite.id ? "Revoking..." : "Revoke"}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {members.length === 0 ? (
        <p className="empty-state">No workspace members found yet.</p>
      ) : null}

      {members.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Role</th>
                <th>Override</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const draftName = draftNames[member.id] ?? member.displayName;
                const draftRole = draftRoles[member.id] ?? member.role;
                const hasPendingChanges =
                  draftName !== member.displayName || draftRole !== member.role;
                const canDeactivate =
                  !member.isActive
                  || (
                    activeMembers.length > 1
                    && (member.role !== "owner" || activeOwners.length > 1)
                  );

                return (
                <tr key={member.id}>
                  <td>
                    <strong>{member.displayName}</strong>
                    <div className="table-note">{member.email}</div>
                  </td>
                  <td className="member-status-cell">
                    <span className={`badge ${member.isActive ? "badge-neutral" : "badge-warning"}`}>
                      {member.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <select
                      className="input"
                      value={draftRoles[member.id] ?? member.role}
                      disabled={pendingMemberId === member.id}
                      onChange={(event) =>
                        setDraftRoles((current) => ({
                          ...current,
                          [member.id]: event.target.value as WorkspaceMemberRole,
                        }))
                      }
                    >
                      <option value="owner">owner</option>
                      <option value="member">member</option>
                    </select>
                  </td>
                  <td>
                    <input
                      className="input"
                      value={draftNames[member.id] ?? member.displayName}
                      onChange={(event) =>
                        setDraftNames((current) => ({
                          ...current,
                          [member.id]: event.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>
                    <div className="action-row">
                      <button
                        className="button"
                        type="button"
                        disabled={pendingMemberId === member.id || !hasPendingChanges}
                        onClick={() =>
                          onUpdateMember(member.id, { displayName: draftName, role: draftRole })
                        }
                      >
                        {pendingMemberId === member.id ? "Saving..." : "Save changes"}
                      </button>
                      <button
                        className="button button-secondary"
                        type="button"
                        disabled={pendingMemberId === member.id || !canDeactivate}
                        onClick={() =>
                          onUpdateMember(member.id, { isActive: !member.isActive })
                        }
                      >
                        {member.isActive ? "Deactivate" : "Reactivate"}
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="muted-text">
        At least one active owner and one active household member must remain. That keeps the
        workspace usable even if you never invite anyone else.
      </p>
    </article>
  );
}
