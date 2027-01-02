import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import test, { type TestContext } from "node:test";
import { POST } from "../../src/app/api/mcp/route";
import { verifySupabaseMcpToken, type McpAuthClient } from "../../src/features/mcp/oauth";

function withEnv(t: TestContext, overrides: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(overrides)) {
    const original = process.env[key];
    t.after(() => {
      if (original === undefined) delete process.env[key];
      else process.env[key] = original;
    });
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

const supabaseEnv = {
  FINAPP_AUTH_MODE: "supabase",
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co/",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
};

const clientClaims = {
  iss: "https://project.supabase.co/auth/v1",
  sub: "user-1",
  aud: "authenticated",
  role: "authenticated",
  client_id: "client-1",
};

function stubAuthClient(options: {
  claims?: Record<string, unknown>;
  claimsError?: Error;
  userId?: string;
  userError?: Error;
}) {
  const calls: string[] = [];
  const client: McpAuthClient = {
    getClaims: async () => {
      calls.push("getClaims");
      return options.claimsError
        ? { data: null, error: options.claimsError }
        : { data: { claims: options.claims ?? clientClaims }, error: null };
    },
    getUser: async () => {
      calls.push("getUser");
      return options.userError
        ? { data: { user: null }, error: options.userError }
        : { data: { user: { id: options.userId ?? "user-1" } }, error: null };
    },
  };
  return { client, calls };
}

test("Supabase OAuth client tokens verify with getClaims and a live getUser check", async (t) => {
  withEnv(t, supabaseEnv);
  const { client, calls } = stubAuthClient({});
  assert.deepEqual(await verifySupabaseMcpToken("token", client), { userId: "user-1", clientId: "client-1" });
  assert.deepEqual(calls, ["getClaims", "getUser"]);
});

test("Supabase token verification rejects sessions and tokens Supabase did not issue to an OAuth client", async (t) => {
  withEnv(t, supabaseEnv);
  const browserSessionClaims: Record<string, unknown> = { ...clientClaims };
  delete browserSessionClaims.client_id;
  const rejectedClaimSets = {
    "browser session without client_id": browserSessionClaims,
    "empty client_id": { ...clientClaims, client_id: "" },
    "other issuer": { ...clientClaims, iss: "https://other.supabase.co/auth/v1" },
    "anonymous role": { ...clientClaims, role: "anon" },
  };
  for (const [label, claims] of Object.entries(rejectedClaimSets)) {
    const { client, calls } = stubAuthClient({ claims });
    assert.equal(await verifySupabaseMcpToken("token", client), null, label);
    assert.deepEqual(calls, ["getClaims"], label);
  }

  const invalidSignature = stubAuthClient({ claimsError: new Error("Invalid JWT signature") });
  assert.equal(await verifySupabaseMcpToken("token", invalidSignature.client), null);
  const revoked = stubAuthClient({ userError: new Error("Session not found") });
  assert.equal(await verifySupabaseMcpToken("token", revoked.client), null);
  const otherUser = stubAuthClient({ userId: "user-2" });
  assert.equal(await verifySupabaseMcpToken("token", otherUser.client), null);
});

test("Supabase token verification rejects tokens that make getClaims throw", async (t) => {
  withEnv(t, supabaseEnv);
  t.mock.method(globalThis, "fetch", async () => Response.json({ message: "Invalid JWT" }, { status: 401 }));
  const undecodableToken = "abc.def.ghi";
  assert.equal(await verifySupabaseMcpToken(undecodableToken), null);
});

test("Supabase token verification is off outside Supabase auth mode", async (t) => {
  withEnv(t, { FINAPP_AUTH_MODE: "dev" });
  const { client, calls } = stubAuthClient({});
  assert.equal(await verifySupabaseMcpToken("token", client), null);
  assert.deepEqual(calls, []);
});

test("MCP ignores the removed static bearer token configuration", async (t) => {
  const token = randomBytes(32).toString("hex");
  const staticTokenEnv = {
    FINAPP_MCP_USER_ID: "user",
    FINAPP_MCP_WORKSPACE_ID: "workspace",
    FINAPP_MCP_TOKEN_SHA256: createHash("sha256").update(token).digest("hex"),
  };
  withEnv(t, { ...supabaseEnv, ...staticTokenEnv });
  t.mock.method(globalThis, "fetch", async () => Response.json({ message: "Invalid JWT" }, { status: 401 }));
  const call = () =>
    POST(
      new Request("https://homebooks.example/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
    );

  const supabaseResponse = await call();
  assert.equal(supabaseResponse.status, 401);
  assert.match(supabaseResponse.headers.get("www-authenticate") ?? "", /error="invalid_token"/);

  process.env.FINAPP_AUTH_MODE = "dev";
  assert.equal((await call()).status, 404);
});
