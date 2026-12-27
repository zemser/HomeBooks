import type { OAuthGrant } from "@supabase/supabase-js";
import { Suspense } from "react";

import { RouteDataFallback } from "@/components/app-shell/route-data-fallback";
import { OAuthGrantsCard } from "@/components/settings/oauth-grants-card";
import { SettingsPageClient } from "@/components/settings/settings-page-client";
import { PageHeader } from "@/components/ui/page-header";
import { listMcpWriteGrantClientIds } from "@/features/mcp/write-grants";
import { listWorkspaceCategories } from "@/features/workspaces/categories";
import { withCurrentWorkspaceDb } from "@/features/workspaces/current-context";
import {
  listPendingInvitesForEmail,
  listWorkspaceInvites,
} from "@/features/workspaces/invites";
import { listWorkspaceMembersForSettings } from "@/features/workspaces/members";
import { getWorkspaceSettingsSnapshot } from "@/features/workspaces/settings";
import type { WorkspaceCategoryItem, WorkspaceInviteItem, WorkspaceMemberRole, WorkspaceMemberSettingsItem, WorkspaceSettingsSnapshot } from "@/features/workspaces/types";
import { getFinappAuthMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function loadInitialOAuthGrants(): Promise<{
  showCard: boolean;
  enabled: boolean;
  grants: OAuthGrant[];
  notice?: string;
}> {
  if (getFinappAuthMode() !== "supabase") {
    return { showCard: false, enabled: false, grants: [] };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.oauth.listGrants();
    if (error) {
      return {
        showCard: true,
        enabled: false,
        grants: [],
        notice:
          "Connected AI assistants will appear here once OAuth 2.1 Server is enabled in your Supabase project.",
      };
    }
    return {
      showCard: true,
      enabled: true,
      grants: data ?? [],
    };
  } catch {
    return {
      showCard: true,
      enabled: false,
      grants: [],
      notice:
        "Connected AI assistants will appear here once OAuth 2.1 Server is enabled in your Supabase project.",
    };
  }
}

async function SettingsData() {
  const [
    { settings, members, categories, outgoingInvites, incomingInvites, currentMemberRole, writeEnabledClientIds },
    oauthGrants,
  ] = await Promise.all([
    withCurrentWorkspaceDb(async (context, db): Promise<{
      settings: WorkspaceSettingsSnapshot;
      members: WorkspaceMemberSettingsItem[];
      categories: WorkspaceCategoryItem[];
      outgoingInvites: WorkspaceInviteItem[];
      incomingInvites: WorkspaceInviteItem[];
      currentMemberRole: WorkspaceMemberRole;
      writeEnabledClientIds: string[];
    }> => {
      const [settings, members, categories, outgoingInvites, incomingInvites, writeEnabledClientIds] = await Promise.all([
        getWorkspaceSettingsSnapshot(context, db),
        listWorkspaceMembersForSettings(context, db),
        listWorkspaceCategories(context, db),
        listWorkspaceInvites(context, db),
        listPendingInvitesForEmail(db, context.appUser.email),
        getFinappAuthMode() === "supabase"
          ? listMcpWriteGrantClientIds(db, { workspaceId: context.workspaceId, userId: context.userId })
          : [],
      ]);

      return {
        settings,
        members,
        categories,
        outgoingInvites,
        incomingInvites,
        currentMemberRole: (context.membership.role === "owner"
          ? "owner"
          : "member") satisfies WorkspaceMemberRole,
        writeEnabledClientIds,
      };
    }),
    loadInitialOAuthGrants(),
  ]);

  return (
    <div className="flex flex-col gap-6" data-testid="settings-content">
      <SettingsPageClient
        key={settings.workspaceId}
        currentMemberRole={currentMemberRole}
        initialCategories={categories}
        initialIncomingInvites={incomingInvites}
        initialInvites={outgoingInvites}
        initialMembers={members}
        initialSettings={settings}
      />
      {oauthGrants.showCard ? (
        <OAuthGrantsCard
          initialEnabled={oauthGrants.enabled}
          initialGrants={oauthGrants.grants}
          initialNotice={oauthGrants.notice}
          initialWriteEnabledClientIds={writeEnabledClientIds}
        />
      ) : null}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <main>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <PageHeader
          testId="settings-shell"
          eyebrow="Settings"
          title="Workspace settings"
          description="Manage currency, categories, and household members in one place."
        />
        <Suspense fallback={<RouteDataFallback label="Workspace settings" />}>
          <SettingsData />
        </Suspense>
      </div>
    </main>
  );
}
