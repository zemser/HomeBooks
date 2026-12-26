import type { WorkspaceMemberSettingsItem } from "@/features/workspaces/types";

export function SharedSettlementsToggleCard({
  members,
  activeMembers,
  activeOwners,
  settlementReady,
}: {
  members: WorkspaceMemberSettingsItem[];
  activeMembers: WorkspaceMemberSettingsItem[];
  activeOwners: WorkspaceMemberSettingsItem[];
  settlementReady: boolean;
}) {
  return (
    <article className="card stack compact" id="members">
      <div className="page-actions">
        <div>
          <h2>Optional shared settlements</h2>
          <p className="muted-text">
            The rest of the app works fine for one person. Shared settlements only matter if
            you later want to split expenses with someone who has joined.
          </p>
        </div>
      </div>

      <div className="summary-strip">
        <div>
          <strong>{activeMembers.length}</strong>
          <span>Active members now</span>
        </div>
        <div>
          <strong>{members.length}</strong>
          <span>Total member records</span>
        </div>
        <div>
          <strong>{activeOwners.length}</strong>
          <span>Owners with access</span>
        </div>
        <div>
          <strong>{settlementReady ? "Available" : "Optional"}</strong>
          <span>Settlement rule</span>
        </div>
      </div>

      <p className="muted-text">
        {settlementReady
          ? "Shared settlements are available if you want to use them."
          : activeMembers.length < 2
            ? "Solo use is fully supported. Invite someone later if you want shared settlements."
            : "You have more than one active member, so shared settlements are available if you need them."}
      </p>
    </article>
  );
}
