import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BrandMark } from "@/components/brand/brand-mark";
import { PRODUCT_NAME } from "@/lib/brand";
import { getFinappAuthMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type OAuthConsentPageProps = {
  searchParams?: Promise<{
    authorization_id?: string;
    error?: string;
  }>;
};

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
    <main>
      <div className="page-shell auth-shell">
        <section className="auth-brand">
          <BrandMark />
          <div className="auth-brand-copy">
            <p className="auth-brand-name">{PRODUCT_NAME}</p>
            <p className="auth-brand-tagline">
              Private household money, for the people who live here.
            </p>
          </div>
        </section>

        <section className="card auth-card stack" data-testid="oauth-consent-shell">
          {error ? (
            <p className="status error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="auth-card-header">
            <h1>{title}</h1>
            <p className="muted-text">{description}</p>
          </div>

          {children}
        </section>
      </div>
    </main>
  );
}

async function ConsentContent({ searchParams }: OAuthConsentPageProps) {
  const params = await searchParams;
  const authorizationId = params?.authorization_id?.trim();
  const errorMessage = params?.error?.trim();

  if (getFinappAuthMode() !== "supabase") {
    return (
      <ConsentFrame
        description="OAuth authorization is only available when HomeBooks runs in Supabase auth mode."
        title="OAuth unavailable"
      >
        <Link className="button button-secondary" href="/">
          Return to HomeBooks
        </Link>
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
        <Link className="button button-secondary" href="/">
          Return to HomeBooks
        </Link>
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
        <Link className="button button-secondary" href="/">
          Return to HomeBooks
        </Link>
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
      <div className="stack">
        <div className="status neutral">
          <strong>Read-only access</strong> to your monthly household reports and supporting
          transaction evidence. This connection cannot modify, import, or delete your data.
        </div>

        <dl className="stack" style={{ margin: 0, gap: "0.5rem" }}>
          <div>
            <dt className="muted-text" style={{ fontSize: "0.85rem" }}>
              Signed in as
            </dt>
            <dd style={{ margin: 0, fontWeight: 500 }}>{authDetails.user.email}</dd>
          </div>

          <div>
            <dt className="muted-text" style={{ fontSize: "0.85rem" }}>
              Redirect destination
            </dt>
            <dd style={{ margin: 0, wordBreak: "break-all", fontSize: "0.9rem" }}>
              {authDetails.redirect_uri}
            </dd>
          </div>

          {requestedScopes.length > 0 ? (
            <div>
              <dt className="muted-text" style={{ fontSize: "0.85rem" }}>
                Requested permissions
              </dt>
              <dd style={{ margin: 0 }}>
                <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
                  {requestedScopes.map((scope) => (
                    <li key={scope}>{SCOPE_DESCRIPTIONS[scope] ?? scope}</li>
                  ))}
                </ul>
              </dd>
            </div>
          ) : null}
        </dl>

        <form action="/api/oauth/decision" className="stack" method="POST">
          <input name="authorization_id" type="hidden" value={authorizationId} />
          <div className="action-row">
            <button className="button" name="decision" type="submit" value="approve">
              Approve access
            </button>
            <button
              className="button button-secondary"
              name="decision"
              type="submit"
              value="deny"
            >
              Deny
            </button>
          </div>
        </form>

        <p className="auth-trust">
          You can revoke this assistant&apos;s access anytime in{" "}
          <Link href="/settings">Settings</Link>.
        </p>
      </div>
    </ConsentFrame>
  );
}

export default function OAuthConsentPage({ searchParams }: OAuthConsentPageProps) {
  return (
    <Suspense
      fallback={
        <main>
          <div className="page-shell auth-shell">
            <div aria-busy="true" className="card auth-card">
              Loading authorization request…
            </div>
          </div>
        </main>
      }
    >
      <ConsentContent searchParams={searchParams} />
    </Suspense>
  );
}
