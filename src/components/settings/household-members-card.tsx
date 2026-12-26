"use client";

import { useId } from "react";

import { Badge } from "@/components/ui/badge";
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
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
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
  isAnyMutationPending,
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
  isAnyMutationPending: boolean;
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
  const fieldId = useId();

  return (
    <Card className="grid gap-4">
      <CardHeader>
        <div className="min-w-0 space-y-1">
          <CardTitle>Household members</CardTitle>
          <CardDescription>
            Invite someone with their email. They join after signing in with that same
            address. No email is sent from the app.
          </CardDescription>
        </div>
      </CardHeader>

      {canInvite ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            onCreateInvite();
          }}
        >
          <Field className="min-w-0 flex-[1_1_16rem]">
            <FieldLabel htmlFor={`${fieldId}-invite`}>Invite email</FieldLabel>
            <Input
              id={`${fieldId}-invite`}
              autoCapitalize="none"
              autoComplete="email"
              dir="ltr"
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="alex@example.com"
              type="email"
              value={inviteEmail}
            />
          </Field>
          <Button
            type="submit"
            className="max-sm:w-full"
            loading={pendingInviteId === "new"}
            disabled={isAnyMutationPending}
          >
            {pendingInviteId === "new" ? "Saving..." : "Invite"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted">Ask an owner if you want to invite someone else.</p>
      )}

      {invites.length > 0 ? (
        <DataTable ariaLabel="Pending invites" minWidthClassName="min-w-[32rem]">
          <DataTableHeader>
            <tr>
              <DataTableHead className="text-start">Pending invite</DataTableHead>
              <DataTableHead className="text-start">Invited by</DataTableHead>
              <DataTableHead className="text-end">
                <span className="sr-only">Actions</span>
              </DataTableHead>
            </tr>
          </DataTableHeader>
          <DataTableBody>
            {invites.map((invite) => (
              <DataTableRow key={invite.id}>
                <DataTableCell>
                  <div className="font-medium">{invite.invitedEmail}</div>
                  <div className="text-xs text-muted">Waiting for them to sign in and join</div>
                </DataTableCell>
                <DataTableCell>
                  <span dir="auto">{invite.invitedByDisplayName}</span>
                </DataTableCell>
                <DataTableCell className="text-end">
                  {canInvite ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={pendingInviteId === invite.id}
                      disabled={isAnyMutationPending}
                      onClick={() => onRevokeInvite(invite.id)}
                    >
                      {pendingInviteId === invite.id ? "Revoking..." : "Revoke"}
                    </Button>
                  ) : null}
                </DataTableCell>
              </DataTableRow>
            ))}
          </DataTableBody>
        </DataTable>
      ) : null}

      {members.length === 0 ? (
        <EmptyState
          variant="plain"
          headingLevel="h3"
          className="py-6"
          title="No workspace members found yet"
        />
      ) : (
        <DataTable ariaLabel="Household members" minWidthClassName="min-w-[46rem]">
          <DataTableHeader>
            <tr>
              <DataTableHead className="text-start">Name</DataTableHead>
              <DataTableHead className="text-start">Status</DataTableHead>
              <DataTableHead className="text-start">Role</DataTableHead>
              <DataTableHead className="text-start">Override</DataTableHead>
              <DataTableHead className="text-end">
                <span className="sr-only">Actions</span>
              </DataTableHead>
            </tr>
          </DataTableHeader>
          <DataTableBody>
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
              const isPending = pendingMemberId === member.id;

              return (
                <DataTableRow key={member.id}>
                  <DataTableCell>
                    <div dir="auto" className="font-medium">{member.displayName}</div>
                    <div className="text-xs text-muted">{member.email}</div>
                  </DataTableCell>
                  <DataTableCell>
                    <Badge tone={member.isActive ? "neutral" : "warning"}>
                      {member.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </DataTableCell>
                  <DataTableCell>
                    <Select
                      aria-label={`Role for ${member.displayName}`}
                      wrapperClassName="w-28"
                      className="h-9"
                      value={draftRole}
                      disabled={isPending}
                      onChange={(event) =>
                        setDraftRoles((current) => ({
                          ...current,
                          [member.id]: event.target.value as WorkspaceMemberRole,
                        }))
                      }
                    >
                      <option value="owner">owner</option>
                      <option value="member">member</option>
                    </Select>
                  </DataTableCell>
                  <DataTableCell>
                    <Input
                      aria-label={`Display name override for ${member.displayName}`}
                      dir="auto"
                      className="h-9 min-w-36"
                      value={draftName}
                      onChange={(event) =>
                        setDraftNames((current) => ({
                          ...current,
                          [member.id]: event.target.value,
                        }))
                      }
                    />
                  </DataTableCell>
                  <DataTableCell className="text-end">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        loading={isPending}
                        disabled={isAnyMutationPending || !hasPendingChanges}
                        onClick={() => onUpdateMember(member.id, { displayName: draftName, role: draftRole })}
                      >
                        {isPending ? "Saving..." : "Save changes"}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isAnyMutationPending || !canDeactivate}
                        onClick={() => onUpdateMember(member.id, { isActive: !member.isActive })}
                      >
                        {member.isActive ? "Deactivate" : "Reactivate"}
                      </Button>
                    </div>
                  </DataTableCell>
                </DataTableRow>
              );
            })}
          </DataTableBody>
        </DataTable>
      )}

      <p className="text-xs leading-relaxed text-muted">
        At least one active owner and one active household member must remain. That keeps the
        workspace usable even if you never invite anyone else.
      </p>
    </Card>
  );
}
