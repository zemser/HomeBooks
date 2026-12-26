import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  const memberCounts = [
    { label: "Active members now", value: activeMembers.length },
    { label: "Total member records", value: members.length },
    { label: "Owners with access", value: activeOwners.length },
  ];

  return (
    <Card id="members" className="grid gap-4">
      <CardHeader>
        <div className="min-w-0 flex-[1_1_18rem] space-y-1">
          <CardTitle>Optional shared settlements</CardTitle>
          <CardDescription>
            The rest of the app works fine for one person. Shared settlements only matter if
            you later want to split expenses with someone who has joined.
          </CardDescription>
        </div>
        <CardAction>
          <Badge tone={settlementReady ? "positive" : "neutral"}>
            <span className="sr-only">Settlement rule: </span>
            {settlementReady ? "Available" : "Optional"}
          </Badge>
        </CardAction>
      </CardHeader>

      <dl className="grid grid-cols-3 gap-4 rounded-lg border border-default bg-subtle/60 p-3">
        {memberCounts.map((item) => (
          <div key={item.label} className="min-w-0 space-y-0.5">
            <dt className="text-xs font-medium text-muted">{item.label}</dt>
            <dd className="text-lg font-semibold text-primary tabular-nums-lining">{item.value}</dd>
          </div>
        ))}
      </dl>

      <p className="text-sm text-muted">
        {settlementReady
          ? "Shared settlements are available if you want to use them."
          : activeMembers.length < 2
            ? "Solo use is fully supported. Invite someone later if you want shared settlements."
            : "You have more than one active member, so shared settlements are available if you need them."}
      </p>
    </Card>
  );
}
