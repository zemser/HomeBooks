import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand/brand-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBanner } from "@/components/ui/status-banner";
import { withDbTransaction } from "@/db";
import { workspaceMembers } from "@/db/schema";
import {
  AuthContextError,
  requireAuthenticatedContext,
} from "@/features/auth/supabase-user";
import { displayNameFromAuth, ensureAppUser } from "@/features/workspaces/app-user";
import {
  acceptWorkspaceInviteAction,
  declineWorkspaceInviteAction,
} from "@/features/workspaces/invite-actions";
import { listPendingInvitesForEmail } from "@/features/workspaces/invites";
import { createFirstWorkspaceAction } from "@/features/workspaces/onboarding";
import { PRODUCT_NAME } from "@/lib/brand";
import { getFinappAuthMode } from "@/lib/supabase/config";

type OnboardingPageProps = {
  searchParams?: Promise<{
    error?: string;
  }>;
};

async function OnboardingForm({ searchParams }: OnboardingPageProps) {
  if (getFinappAuthMode() !== "supabase") {
    redirect("/");
  }

  let user;
  try {
    user = await requireAuthenticatedContext();
  } catch (error) {
    if (error instanceof AuthContextError) {
      redirect("/sign-in");
    }
    throw error;
  }

  const { existingMember, invites } = await withDbTransaction(user.userId, async (db) => {
    const existingMember = await db.query.workspaceMembers.findFirst({
      where: and(
        eq(workspaceMembers.userId, user.userId),
        eq(workspaceMembers.isActive, true),
      ),
    });

    if (existingMember) {
      return { existingMember, invites: [] };
    }

    const appUser = await ensureAppUser(db, user);
    const invites = await listPendingInvitesForEmail(db, appUser.email);
    return { existingMember: null, invites };
  });

  if (existingMember) {
    redirect("/");
  }

  const params = await searchParams;
  const defaultDisplayName = displayNameFromAuth(user, "");
  const hasInvites = invites.length > 0;

  return (
    <div className="space-y-6">
      {params?.error ? <StatusBanner tone="negative">{params.error}</StatusBanner> : null}

      {hasInvites ? (
        <section aria-label="Pending invitations" className="space-y-3">
          {invites.map((invite) => (
            <Card as="article" className="space-y-4" key={invite.id} padding="lg">
              <div className="space-y-1.5">
                <Badge tone="brand">Household invite</Badge>
                <h2 className="text-base font-semibold tracking-[-0.015em] text-primary">
                  Join {invite.workspaceName}
                </h2>
                <p className="text-sm text-muted">
                  {invite.invitedByDisplayName} invited {invite.invitedEmail} to this household.
                  Sign-in email must match.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <form action={acceptWorkspaceInviteAction}>
                  <input name="inviteId" type="hidden" value={invite.id} />
                  <Button type="submit">Join workspace</Button>
                </form>
                <form action={declineWorkspaceInviteAction}>
                  <input name="inviteId" type="hidden" value={invite.id} />
                  <Button type="submit" variant="secondary">
                    Decline
                  </Button>
                </form>
              </div>
            </Card>
          ))}
        </section>
      ) : null}

      <Card padding="lg">
        <form action={createFirstWorkspaceAction} className="space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-[-0.015em] text-primary">
              {hasInvites ? "Or create your own workspace" : "Create your household workspace"}
            </h2>
            <p className="text-sm text-muted">
              {hasInvites
                ? "You can still start a separate household. Joining later stays available from settings."
                : "Choose a name, your display name, and the currency your household uses."}
            </p>
          </div>

          <div className="space-y-4">
            <Field>
              <FieldLabel htmlFor="onboarding-workspace-name">Workspace name</FieldLabel>
              <Input
                defaultValue="Household Workspace"
                id="onboarding-workspace-name"
                name="workspaceName"
                required
                type="text"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="onboarding-display-name">Your display name</FieldLabel>
              <Input
                defaultValue={defaultDisplayName}
                id="onboarding-display-name"
                name="displayName"
                required
                type="text"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="onboarding-base-currency">Base currency</FieldLabel>
              <Input
                className="max-w-32 uppercase"
                defaultValue="ILS"
                id="onboarding-base-currency"
                maxLength={3}
                minLength={3}
                name="baseCurrency"
                required
                type="text"
              />
            </Field>
          </div>

          <Button type="submit">Create workspace</Button>
        </form>
      </Card>
    </div>
  );
}

function OnboardingFallback() {
  return (
    <Card
      aria-busy="true"
      aria-label="Loading workspace setup"
      className="space-y-5"
      padding="lg"
    >
      <div className="space-y-2">
        <Skeleton className="h-5 w-52" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-10 max-w-32 rounded-lg" />
        </div>
      </div>
      <Skeleton className="h-10 w-40 rounded-lg" />
    </Card>
  );
}

export default function OnboardingPage({ searchParams }: OnboardingPageProps) {
  return (
    <main className="min-h-screen bg-canvas px-4 py-10 sm:py-16">
      <div className="mx-auto w-full max-w-xl space-y-6">
        <div className="flex items-center gap-3">
          <BrandMark />
          <span className="text-base font-semibold tracking-[-0.02em] text-primary">
            {PRODUCT_NAME}
          </span>
        </div>
        <PageHeader
          description="Join an invite if you have one, or create a new workspace."
          eyebrow="First setup"
          testId="onboarding-shell"
          title="Set up your household"
        />
        <Suspense fallback={<OnboardingFallback />}>
          <OnboardingForm searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
