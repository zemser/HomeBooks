import type {
  WorkspaceCategoryItem,
  WorkspaceInviteItem,
  WorkspaceMemberSettingsItem,
  WorkspaceSettingsSnapshot,
} from "@/features/workspaces/types";

export type WorkspaceMembersResponse = {
  members?: WorkspaceMemberSettingsItem[];
  error?: string;
};

export type WorkspaceSettingsResponse = WorkspaceSettingsSnapshot & {
  error?: string;
};

export type WorkspaceCategoriesResponse = {
  categories?: WorkspaceCategoryItem[];
  error?: string;
};

export type WorkspaceCategoryMutationResponse = {
  error?: string;
};

export type WorkspaceInvitesResponse = {
  invites?: WorkspaceInviteItem[];
  error?: string;
};

export function buildNameDrafts(members: WorkspaceMemberSettingsItem[]) {
  return Object.fromEntries(members.map((member) => [member.id, member.displayName]));
}

export function buildRoleDrafts(members: WorkspaceMemberSettingsItem[]) {
  return Object.fromEntries(members.map((member) => [member.id, member.role]));
}

export function buildCategoryDrafts(categories: WorkspaceCategoryItem[]) {
  return Object.fromEntries(categories.map((category) => [category.id, category.name]));
}
