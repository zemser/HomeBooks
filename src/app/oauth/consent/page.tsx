import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand/brand-mark";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBanner } from "@/components/ui/status-banner";
import { PRODUCT_NAME } from "@/lib/brand";
import { getFinappAuthMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type OAuthConsentPageProps = {
  searchParams?: Promise<{
    authorization_id?: string | string[];
    error?: string | string[];
  }>;
};

function firstParam(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  return typeof candidate === "string" ? candidate.trim() : "";
}

const SCOPE_DESCRIPTIONS: Record<string, string> = {
  email: "Identify your HomeBooks account email",
  openid: "Confirm your HomeBooks account identity",
  profile: "Read your basic account profile",
  phone: "Read your account phone number",
};

function ConsentFrame({
  title,
  description,
  error,
  children,
}: {
  title: string;
  description: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10 sm:py-16">
      <div className="mb-7 flex items-center gap-3">
        <BrandMark />
        <div className="space-y-0.5">
          <p className="text-base font-semibold tracking-[-0.02em] text-primary">
            {PRODUCT_NAME}
          </p>
          <p className="text-xs text-muted">
            Private household money, for the people who live here.
          </p>
        </div>
      </div>

      <Card
        className="w-full max-w-md space-y-5"
        data-testid="oauth-consent-shell"
        padding="lg"
        variant="default"
      >
        {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}

        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-primary">
            {title}
          </h1>
          <p className="text-sm text-muted">{description}</p>
        </div>

        {children}
      </Card>
    </main>
  );
}

async function ConsentContent({ searchParams }: OAuthConsentPageProps) {
  const params = await searchParams;
  const authorizationId = firstParam(params?.authorization_id);
  const errorMessage = firstParam(params?.error) || undefined;

  if (getFinappAuthMode() !== "supabase") {
    return (
      <ConsentFrame
        description="OAuth authorization is only available when HomeBooks runs in Supabase auth mode."
        title="OAuth unavailable"
      >
        <ButtonLink href="/" variant="secondary">
          Return to HomeBooks
        </ButtonLink>
      </ConsentFrame>
    );
  }

  if (!authorizationId) {
    return (
      <ConsentFrame
        description="This authorization link is missing its authorization_id parameter."
        error="Missing authorization request."
        title="Invalid authorization request"
      >
        <ButtonLink href="/" variant="secondary">
          Return to HomeBooks
        </ButtonLink>
      </ConsentFrame>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: claimsData } = await supabase.auth.getClaims();

  if (!claimsData?.claims?.sub) {
    const nextPath = `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`;
    redirect(`/sign-in?next=${encodeURIComponent(nextPath)}`);
  }

  const { data: authDetails, error } =
    await supabase.auth.oauth.getAuthorizationDetails(authorizationId);

  if (error || !authDetails) {
    return (
      <ConsentFrame
        description="The request may have expired or already been completed. Start the connection again from your AI assistant."
        error={error?.message ?? "Invalid or expired authorization request."}
        title="Authorization could not be loaded"
      >
        <ButtonLink href="/" variant="secondary">
          Return to HomeBooks
        </ButtonLink>
      </ConsentFrame>
    );
  }

  if (!("authorization_id" in authDetails)) {
    redirect(authDetails.redirect_url);
  }

  const clientName = authDetails.client.name?.trim() || "An MCP client";
  const requestedScopes = authDetails.scope
    .split(/\s+/)
    .map((scope) => scope.trim())
    .filter(Boolean);

  return (
    <ConsentFrame
      description={`${clientName} wants to connect to your ${PRODUCT_NAME} account via MCP.`}
      error={errorMessage}
      title={`Authorize ${clientName}`}
    >
      <div className="space-y-4">
        <StatusBanner title="Read access" tone="info">
          Read access to your household reports, accounts, portfolio, and month completeness.
          Adding manual entries stays off until you turn it on for this assistant in Settings.
          No assistant can edit, delete, or move money.
        </StatusBanner>

        <dl className="space-y-3 rounded-xl border border-default bg-subtle/60 p-4 text-sm">
          <div className="space-y-0.5">
            <dt className="text-xs font-medium text-muted">Signed in as</dt>
            <dd className="font-medium text-primary">{authDetails.user.email}</dd>
          </div>

          <div className="space-y-0.5">
            <dt className="text-xs font-medium text-muted">Redirect destination</dt>
            <dd className="break-all text-primary">{authDetails.redirect_uri}</dd>
          </div>

          {requestedScopes.length > 0 ? (
            <div className="space-y-1">
              <dt className="text-xs font-medium text-muted">Requested permissions</dt>
              <dd>
                <ul className="list-disc space-y-1 ps-5 text-primary">
                  {requestedScopes.map((scope) => (
                    <li key={scope}>{SCOPE_DESCRIPTIONS[scope] ?? scope}</li>
                  ))}
                </ul>
              </dd>
            </div>
          ) : null}
        </dl>

        <form action="/api/oauth/decision" method="POST">
          <input name="authorization_id" type="hidden" value={authorizationId} />
          <div className="flex flex-wrap items-center gap-2.5">
            <Button className="flex-1" name="decision" type="submit" value="approve">
              Approve access
            </Button>
            <Button
              className="flex-1"
              name="decision"
              type="submit"
              value="deny"
              variant="secondary"
            >
              Deny
            </Button>
          </div>
        </form>

        <p className="text-center text-xs text-caption">
          You can revoke this assistant&apos;s access anytime in{" "}
          <Link
            className="font-medium text-accent-primary underline-offset-4 hover:text-accent-hover hover:underline"
            href="/settings"
          >
            Settings
          </Link>
          .
        </p>
      </div>
    </ConsentFrame>
  );
}

function ConsentFallback() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10 sm:py-16">
      <div className="mb-7 flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-lg" />
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-52" />
        </div>
      </div>
      <Card
        aria-busy="true"
        aria-label="Loading authorization request"
        className="w-full max-w-md space-y-5"
        padding="lg"
      >
        <div className="space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <div className="flex gap-2.5">
          <Skeleton className="h-10 flex-1 rounded-lg" />
          <Skeleton className="h-10 flex-1 rounded-lg" />
        </div>
      </Card>
    </main>
  );
}

export default function OAuthConsentPage({ searchParams }: OAuthConsentPageProps) {
  return (
    <Suspense fallback={<ConsentFallback />}>
      <ConsentContent searchParams={searchParams} />
    </Suspense>
  );
}
