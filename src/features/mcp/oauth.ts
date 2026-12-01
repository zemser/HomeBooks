import { createHash, timingSafeEqual } from "node:crypto";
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
  | {
      status: "authenticated";
      userId: string;
      workspaceId: string | null;
      authMethod: "oauth" | "static_token";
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

function getStaticMcpConfig() {
  const hash = process.env.FINAPP_MCP_TOKEN_SHA256 ?? "";
  const userId = process.env.FINAPP_MCP_USER_ID?.trim();
  const workspaceId = process.env.FINAPP_MCP_WORKSPACE_ID?.trim();
  if (!/^[a-f0-9]{64}$/.test(hash) || !userId || !workspaceId) return null;
  return { hash, userId, workspaceId };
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

async function verifySupabaseMcpToken(token: string) {
  const config = getSupabaseMcpConfig();
  if (!config) return null;
  const supabase = createClient(config.supabaseUrl, config.publishableKey, {
    ...noRealtimeOptions,
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user?.id) return null;
  return { userId: data.user.id };
}

export async function authenticateMcpRequest(request: Request): Promise<McpAuthResult> {
  const staticConfig = getStaticMcpConfig();
  const oauthEnabled = getMcpAuthorizationServerUrl() !== null;
  if (!staticConfig && !oauthEnabled) {
    return { status: "unavailable" };
  }

  const token = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) {
    return { status: "unauthorized", tokenProvided: false };
  }

  if (
    staticConfig &&
    timingSafeEqual(
      createHash("sha256").update(token).digest(),
      Buffer.from(staticConfig.hash, "hex"),
    )
  ) {
    return {
      status: "authenticated",
      userId: staticConfig.userId,
      workspaceId: staticConfig.workspaceId,
      authMethod: "static_token",
    };
  }

  if (oauthEnabled) {
    const verified = await verifySupabaseMcpToken(token);
    if (verified) {
      return {
        status: "authenticated",
        userId: verified.userId,
        workspaceId: null,
        authMethod: "oauth",
      };
    }
  }

  return { status: "unauthorized", tokenProvided: true };
}
