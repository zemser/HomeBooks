import { NextResponse } from "next/server";

import { getFinappAuthMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (getFinappAuthMode() !== "supabase") {
    return NextResponse.json({ error: "OAuth authorization is unavailable." }, { status: 404 });
  }

  const requestUrl = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== requestUrl.origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const formData = await request.formData();
  const rawAuthorizationId = formData.get("authorization_id");
  const rawDecision = formData.get("decision");
  const authorizationId = typeof rawAuthorizationId === "string" ? rawAuthorizationId.trim() : "";
  const decision = typeof rawDecision === "string" ? rawDecision.trim() : "";

  if (!authorizationId) {
    return NextResponse.json({ error: "Missing authorization_id." }, { status: 400 });
  }

  if (decision !== "approve" && decision !== "deny") {
    return NextResponse.json({ error: "Invalid authorization decision." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: claimsData } = await supabase.auth.getClaims();

  if (!claimsData?.claims?.sub) {
    const nextPath = `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`;
    const signInUrl = new URL("/sign-in", requestUrl.origin);
    signInUrl.searchParams.set("next", nextPath);
    return NextResponse.redirect(signInUrl, 303);
  }

  const result =
    decision === "approve"
      ? await supabase.auth.oauth.approveAuthorization(authorizationId, {
          skipBrowserRedirect: true,
        })
      : await supabase.auth.oauth.denyAuthorization(authorizationId, {
          skipBrowserRedirect: true,
        });

  if (result.error || !result.data?.redirect_url) {
    const consentUrl = new URL("/oauth/consent", requestUrl.origin);
    consentUrl.searchParams.set("authorization_id", authorizationId);
    consentUrl.searchParams.set(
      "error",
      result.error?.message ?? "Could not complete the authorization request.",
    );
    return NextResponse.redirect(consentUrl, 303);
  }

  return NextResponse.redirect(result.data.redirect_url, 303);
}
