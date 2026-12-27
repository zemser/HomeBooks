import { NextResponse } from "next/server";
import { z } from "zod/v4";

import { withDbTransaction, type DbExecutor } from "@/db";
import { withCurrentWorkspaceDb, type CurrentWorkspaceContext } from "@/features/workspaces/current-context";
import { getFinappAuthMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteMcpWriteGrants, listMcpWriteGrantClientIds, setMcpWriteGrant } from "./write-grants";

type SupabaseSessionClient = Pick<Awaited<ReturnType<typeof createSupabaseServerClient>>, "auth">;

export type OAuthRouteDeps = {
  getSupabase: () => Promise<SupabaseSessionClient>;
  withWorkspaceDb: <T>(fn: (context: CurrentWorkspaceContext, db: DbExecutor) => Promise<T>) => Promise<T>;
  withUserDb: <T>(userId: string, fn: (db: DbExecutor) => Promise<T>) => Promise<T>;
  listWriteGrantClientIds: typeof listMcpWriteGrantClientIds;
  setWriteGrant: typeof setMcpWriteGrant;
  deleteWriteGrants: typeof deleteMcpWriteGrants;
};

const defaultDeps: OAuthRouteDeps = {
  getSupabase: createSupabaseServerClient,
  withWorkspaceDb: withCurrentWorkspaceDb,
  withUserDb: (userId, fn) => withDbTransaction(userId, fn),
  listWriteGrantClientIds: listMcpWriteGrantClientIds,
  setWriteGrant: setMcpWriteGrant,
  deleteWriteGrants: deleteMcpWriteGrants,
};

const clientIdSchema = z.string().trim().min(1);
const revokeGrantSchema = z.object({ clientId: clientIdSchema });
const writeGrantSchema = z.object({ clientId: clientIdSchema, enabled: z.boolean() });

const oauthServerDisabledNotice =
  "Connected AI assistants will appear here once OAuth 2.1 Server is enabled in your Supabase project.";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

async function readSession(deps: OAuthRouteDeps) {
  const supabase = await deps.getSupabase();
  const { data } = await supabase.auth.getClaims();
  return { supabase, claims: data?.claims };
}

export function createOAuthGrantHandlers(deps: OAuthRouteDeps = defaultDeps) {
  async function GET() {
    if (getFinappAuthMode() !== "supabase") {
      return NextResponse.json({ enabled: false, grants: [] });
    }
    const { supabase, claims } = await readSession(deps);
    if (!claims?.sub) return jsonError("Authentication required.", 401);

    const { data, error } = await supabase.auth.oauth.listGrants();
    if (error) {
      return NextResponse.json({ enabled: false, grants: [], notice: oauthServerDisabledNotice });
    }
    const writeEnabledClientIds = new Set(
      await deps.withWorkspaceDb((context, db) =>
        deps.listWriteGrantClientIds(db, { workspaceId: context.workspaceId, userId: context.userId }),
      ),
    );
    return NextResponse.json({
      enabled: true,
      grants: (data ?? []).map((grant) => ({ ...grant, writeEnabled: writeEnabledClientIds.has(grant.client.id) })),
    });
  }

  async function PATCH(request: Request) {
    if (getFinappAuthMode() !== "supabase") return jsonError("OAuth grants are unavailable.", 404);
    const { supabase, claims } = await readSession(deps);
    if (!claims?.sub) return jsonError("Authentication required.", 401);
    if (claims.client_id) return jsonError("Connected assistants cannot change assistant access.", 403);

    const parsed = writeGrantSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("A valid clientId and enabled flag are required.", 400);
    const { clientId, enabled } = parsed.data;

    const { data, error } = await supabase.auth.oauth.listGrants();
    if (error) return jsonError("Could not load connected assistants.", 400);
    if (!data?.some((grant) => grant.client.id === clientId)) {
      return jsonError("This assistant is not connected to your account.", 404);
    }

    await deps.withWorkspaceDb((context, db) =>
      deps.setWriteGrant(db, { workspaceId: context.workspaceId, userId: context.userId, clientId, enabled }),
    );
    return NextResponse.json({ ok: true, clientId, writeEnabled: enabled });
  }

  async function DELETE(request: Request) {
    if (getFinappAuthMode() !== "supabase") return jsonError("OAuth grants are unavailable.", 404);
    const { supabase, claims } = await readSession(deps);
    const userId = claims?.sub;
    if (!userId) return jsonError("Authentication required.", 401);

    const parsed = revokeGrantSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("A valid clientId is required.", 400);
    const { clientId } = parsed.data;

    const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
    if (error) return jsonError(error.message || "Could not revoke OAuth access.", 400);

    await deps.withUserDb(userId, (db) => deps.deleteWriteGrants(db, { userId, clientId }));
    return NextResponse.json({ ok: true });
  }

  return { GET, PATCH, DELETE };
}

export function createOAuthDecisionHandler(deps: OAuthRouteDeps = defaultDeps) {
  return async function POST(request: Request) {
    if (getFinappAuthMode() !== "supabase") {
      return jsonError("OAuth authorization is unavailable.", 404);
    }

    const requestUrl = new URL(request.url);
    const origin = request.headers.get("origin");
    if (origin !== null && origin !== requestUrl.origin) {
      return jsonError("Invalid request origin.", 403);
    }

    const formData = await request.formData();
    const rawAuthorizationId = formData.get("authorization_id");
    const rawDecision = formData.get("decision");
    const authorizationId = typeof rawAuthorizationId === "string" ? rawAuthorizationId.trim() : "";
    const decision = typeof rawDecision === "string" ? rawDecision.trim() : "";

    if (!authorizationId) return jsonError("Missing authorization_id.", 400);
    if (decision !== "approve" && decision !== "deny") {
      return jsonError("Invalid authorization decision.", 400);
    }

    const { supabase, claims } = await readSession(deps);
    const userId = claims?.sub;
    if (!userId) {
      const nextPath = `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`;
      const signInUrl = new URL("/sign-in", requestUrl.origin);
      signInUrl.searchParams.set("next", nextPath);
      return NextResponse.redirect(signInUrl, 303);
    }

    const backToConsent = (message: string) => {
      const consentUrl = new URL("/oauth/consent", requestUrl.origin);
      consentUrl.searchParams.set("authorization_id", authorizationId);
      consentUrl.searchParams.set("error", message);
      return NextResponse.redirect(consentUrl, 303);
    };

    if (decision === "approve") {
      const { data: details, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
      if (error || !details) {
        return backToConsent(error?.message ?? "Could not complete the authorization request.");
      }
      if ("client" in details) {
        const clientId = details.client.id;
        await deps.withUserDb(userId, (db) => deps.deleteWriteGrants(db, { userId, clientId }));
      }
    }

    const result =
      decision === "approve"
        ? await supabase.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
        : await supabase.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });

    if (result.error || !result.data?.redirect_url) {
      return backToConsent(result.error?.message ?? "Could not complete the authorization request.");
    }

    return NextResponse.redirect(result.data.redirect_url, 303);
  };
}
