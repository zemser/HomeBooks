"use client";

import type { WorkspaceInviteItem } from "@/features/workspaces/types";

export function IncomingInvitesCard({
  incomingInvites,
  pendingInviteId,
  onIncomingInvite,
}: {
  incomingInvites: WorkspaceInviteItem[];
  pendingInviteId: string | null;
  onIncomingInvite: (inviteId: string, action: "accept" | "decline") => void;
}) {
  if (incomingInvites.length === 0) {
    return null;
  }

  return (
    <article className="card stack compact">
      <div className="page-actions">
        <div>
          <h2>Invites for you</h2>
          <p className="muted-text">
            Accepting joins that household. The most recently joined workspace is the one
            you see until we add a switcher.
          </p>
        </div>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Workspace</th>
              <th>Invited by</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {incomingInvites.map((invite) => (
              <tr key={invite.id}>
                <td>
                  <strong>{invite.workspaceName}</strong>
                  <div className="table-note">{invite.invitedEmail}</div>
                </td>
                <td>{invite.invitedByDisplayName}</td>
                <td>
                  <div className="action-row">
                    <button
                      className="button"
                      type="button"
                      disabled={pendingInviteId === invite.id}
                      onClick={() =>
                        onIncomingInvite(invite.id, "accept")
                      }
                    >
                      {pendingInviteId === invite.id ? "Joining..." : "Join"}
                    </button>
                    <button
                      className="button button-secondary"
                      type="button"
                      disabled={pendingInviteId === invite.id}
                      onClick={() =>
                        onIncomingInvite(invite.id, "decline")
                      }
                    >
                      Decline
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
