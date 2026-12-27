import { createClient } from "@supabase/supabase-js";

import { getFinappAuthMode } from "@/lib/supabase/config";
import { noRealtimeOptions } from "@/lib/supabase/noop-websocket";

const METADATA_CORS_HEADERS = {
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Max-Age": "86400",
} as const;

export type McpAuthResult =
  | { status: "unavailable" }
  | { status: "unauthorized"; tokenProvided: boolean }
  | { status: "authenticated"; userId: string; clientId: string };

export type McpAuthClient = {
  getClaims: (jwt: string) => Promise<{ data: { claims: Record<string, unknown> } | null; error: unknown }>;
  getUser: (jwt: string) => Promise<{ data: { user: { id: string } | null }; error: unknown }>;
};

function getSupabaseMcpConfig() {
  if (getFinappAuthMode() !== "supabase") return null;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!supabaseUrl || !publishableKey) return null;
  return {
    supabaseUrl: supabaseUrl.replace(/\/+$/, ""),
    publishableKey,
  };
}

export function getMcpAuthorizationServerUrl() {
  const config = getSupabaseMcpConfig();
  return config ? `${config.supabaseUrl}/auth/v1` : null;
}

export function getMcpResourceUrl(requestUrl: string) {
  return `${new URL(requestUrl).origin}/api/mcp`;
}

export function getMcpResourceMetadataUrl(requestUrl: string) {
  return `${new URL(requestUrl).origin}/.well-known/oauth-protected-resource/api/mcp`;
}

export function buildProtectedResourceMetadata(requestUrl: string) {
  const authServerUrl = getMcpAuthorizationServerUrl();
  if (!authServerUrl) return null;
  return {
    resource: getMcpResourceUrl(requestUrl),
    authorization_servers: [authServerUrl],
    bearer_methods_supported: ["header"] as const,
    scopes_supported: ["email"] as const,
    resource_name: "HomeBooks",
  };
}

export function buildProtectedResourceMetadataResponse(request: Request) {
  const metadata = buildProtectedResourceMetadata(request.url);
  if (!metadata) {
    return Response.json(
      { error: "OAuth MCP is not enabled on this deployment." },
      { status: 404, headers: METADATA_CORS_HEADERS },
    );
  }
  return Response.json(metadata, { headers: METADATA_CORS_HEADERS });
}

export function buildProtectedResourceMetadataOptionsResponse() {
  return new Response(null, { status: 204, headers: METADATA_CORS_HEADERS });
}

export function buildMcpWwwAuthenticateHeader(
  requestUrl: string,
  options?: { invalidToken?: boolean },
) {
  if (!getMcpAuthorizationServerUrl()) return "Bearer";
  const parts = [
    `resource_metadata="${getMcpResourceMetadataUrl(requestUrl)}"`,
    `scope="email"`,
  ];
  if (options?.invalidToken) {
    parts.push(`error="invalid_token"`);
  }
  return `Bearer ${parts.join(", ")}`;
}

export function createMcpAuthClient(config: { supabaseUrl: string; publishableKey: string }): McpAuthClient {
  return createClient(config.supabaseUrl, config.publishableKey, {
    ...noRealtimeOptions,
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }).auth;
}

export async function verifySupabaseMcpToken(token: string, authClient?: McpAuthClient) {
  const config = getSupabaseMcpConfig();
  if (!config) return null;
  const auth = authClient ?? createMcpAuthClient(config);
  // getClaims throws, rather than returning an error, on tokens that fail to decode or use an unsupported alg.
  const claimsResult = await auth.getClaims(token).catch(() => null);
  if (!claimsResult) return null;
  const { data: claimsData, error: claimsError } = claimsResult;
  const claims = claimsData?.claims;
  if (
    claimsError ||
    !claims ||
    claims.iss !== `${config.supabaseUrl}/auth/v1` ||
    claims.role !== "authenticated" ||
    typeof claims.sub !== "string" ||
    typeof claims.client_id !== "string" ||
    claims.client_id.length === 0
  ) {
    return null;
  }
  const { data: userData, error: userError } = await auth.getUser(token);
  if (userError || userData.user?.id !== claims.sub) return null;
  return { userId: claims.sub, clientId: claims.client_id };
}

export async function authenticateMcpRequest(request: Request): Promise<McpAuthResult> {
  if (getMcpAuthorizationServerUrl() === null) {
    return { status: "unavailable" };
  }

  const token = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) {
    return { status: "unauthorized", tokenProvided: false };
  }

  const verified = await verifySupabaseMcpToken(token);
  return verified
    ? { status: "authenticated", ...verified }
    : { status: "unauthorized", tokenProvided: true };
}
