"use client";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import type { WorkspaceInviteItem } from "@/features/workspaces/types";

export function IncomingInvitesCard({
  incomingInvites,
  pendingInviteId,
  isAnyMutationPending,
  onIncomingInvite,
}: {
  incomingInvites: WorkspaceInviteItem[];
  pendingInviteId: string | null;
  isAnyMutationPending: boolean;
  onIncomingInvite: (inviteId: string, action: "accept" | "decline") => void;
}) {
  if (incomingInvites.length === 0) {
    return null;
  }

  return (
    <Card className="grid gap-4">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <CardTitle>Invites for you</CardTitle>
          <CardDescription>
            Accepting joins that household. The most recently joined workspace is the one
            you see until we add a switcher.
          </CardDescription>
        </div>
      </CardHeader>
      <DataTable ariaLabel="Invites for you" minWidthClassName="min-w-[32rem]">
        <DataTableHeader>
          <tr>
            <DataTableHead className="text-start">Workspace</DataTableHead>
            <DataTableHead className="text-start">Invited by</DataTableHead>
            <DataTableHead className="text-end">
              <span className="sr-only">Actions</span>
            </DataTableHead>
          </tr>
        </DataTableHeader>
        <DataTableBody>
          {incomingInvites.map((invite) => {
            const isPending = pendingInviteId === invite.id;

            return (
              <DataTableRow key={invite.id}>
                <DataTableCell>
                  <div dir="auto" className="font-medium">{invite.workspaceName}</div>
                  <div className="text-xs text-muted">{invite.invitedEmail}</div>
                </DataTableCell>
                <DataTableCell>
                  <span dir="auto">{invite.invitedByDisplayName}</span>
                </DataTableCell>
                <DataTableCell className="text-end">
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      loading={isPending}
                      disabled={isAnyMutationPending}
                      onClick={() => onIncomingInvite(invite.id, "accept")}
                    >
                      {isPending ? "Joining..." : "Join"}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={isAnyMutationPending}
                      onClick={() => onIncomingInvite(invite.id, "decline")}
                    >
                      Decline
                    </Button>
                  </div>
                </DataTableCell>
              </DataTableRow>
            );
          })}
        </DataTableBody>
      </DataTable>
    </Card>
  );
}
