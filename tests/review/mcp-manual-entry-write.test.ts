import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import type { DbExecutor } from "../../src/db";
import { createMcpHandlers, resolveMcpCapabilities } from "../../src/features/mcp/handler";
import {
  addManualEntryArgs,
  decideIdempotentWrite,
  DryRunRollback,
  hashManualEntryPayload,
  idempotencyConflictMessage,
  runAddManualEntry,
  writeTurnedOffMessage,
  type AddManualEntryDeps,
  type ManualEntryPreview,
} from "../../src/features/mcp/manual-entry-write";
import { createOAuthDecisionHandler, createOAuthGrantHandlers, type OAuthRouteDeps } from "../../src/features/mcp/oauth-routes";
import { McpToolError } from "../../src/features/mcp/tools";

const caller = { userId: "user-1", clientId: "client-1" };
const context = { userId: "user-1", workspaceId: "workspace-1", memberId: "member-1", baseCurrency: "ILS" };
const entry = { title: "Electricity bill", eventKind: "expense", classificationType: "shared", amount: 120.5, eventDate: "2026-12-01" };
const preview: ManualEntryPreview = {
  title: "Electricity bill", eventKind: "expense", classificationType: "shared", amount: "120.500000",
  currency: "ILS", eventDate: "2026-12-01", ownerName: null, category: null,
};

function parseArgs(overrides: Record<string, unknown> = {}) {
  return addManualEntryArgs.parse({ idempotencyKey: "bill-2026-12", entry, ...overrides });
}

function fakeWriteDeps(overrides: Partial<AddManualEntryDeps> = {}) {
  const calls = { created: 0, audits: [] as unknown[], thrown: [] as unknown[] };
  const deps: AddManualEntryDeps = {
    withWriteContext: async (_userId, fn) => {
      try {
        return await fn(context, {} as DbExecutor);
      } catch (error) {
        calls.thrown.push(error);
        throw error;
      }
    },
    hasWriteGrant: async () => true,
    createEntry: async () => {
      calls.created += 1;
      return { manualEntryId: "entry-1" };
    },
    readPreview: async () => preview,
    findAudit: async () => null,
    insertAudit: async (_db, row) => {
      calls.audits.push(row);
    },
    ...overrides,
  };
  return { deps, calls };
}

test("add_manual_entry args reject malformed input and default to a dry run", () => {
  for (const args of [
    { entry },
    { idempotencyKey: "has spaces in it", entry },
    { idempotencyKey: "short", entry },
    { idempotencyKey: "bill-2026-12", entry: { ...entry, amount: 0 } },
    { idempotencyKey: "bill-2026-12", entry: { ...entry, amount: 1.234 } },
    { idempotencyKey: "bill-2026-12", entry: { ...entry, eventDate: "2026-13-01" } },
    { idempotencyKey: "bill-2026-12", entry: { ...entry, eventDate: "01/12/2026" } },
    { idempotencyKey: "bill-2026-12", entry: { ...entry, workspaceId: "other" } },
    { idempotencyKey: "bill-2026-12", entry, workspaceId: "other" },
    { idempotencyKey: "bill-2026-12" },
  ]) {
    assert.equal(addManualEntryArgs.safeParse(args).success, false, JSON.stringify(args));
  }
  assert.equal(parseArgs().dryRun, true);
  assert.equal(parseArgs({ dryRun: false }).dryRun, false);
  assert.equal(parseArgs({ entry: { ...entry, title: "  Rent  " } }).entry.title, "Rent");
});

test("a dry run creates through the real path, rolls back with the sentinel and writes no audit", async () => {
  const { deps, calls } = fakeWriteDeps();
  const result = await runAddManualEntry(caller, parseArgs(), deps);
  assert.deepEqual(result, { dryRun: true, valid: true, preview });
  assert.equal(calls.created, 1);
  assert.equal(calls.thrown.length, 1);
  assert.ok(calls.thrown[0] instanceof DryRunRollback);
  assert.deepEqual(calls.audits, []);
});

test("decideIdempotentWrite creates, replays the original id, or reports a conflict", () => {
  assert.deepEqual(decideIdempotentWrite(null, "a".repeat(64)), { action: "create" });
  const existing = { payloadSha256: "a".repeat(64), resultManualEntryId: "entry-1" };
  assert.deepEqual(decideIdempotentWrite(existing, "a".repeat(64)), { action: "replay", manualEntryId: "entry-1" });
  assert.deepEqual(decideIdempotentWrite(existing, "b".repeat(64)), { action: "conflict" });
});

test("the payload hash ignores key order and treats undefined optionals as omitted", () => {
  const parsed = parseArgs().entry;
  const reordered = { eventDate: "2026-12-01", amount: 120.5, classificationType: "shared", eventKind: "expense", title: "Electricity bill" } as const;
  assert.equal(hashManualEntryPayload(parsed), hashManualEntryPayload(reordered));
  assert.equal(hashManualEntryPayload(parsed), hashManualEntryPayload({ ...parsed, category: undefined, payerMemberId: undefined }));
  assert.match(hashManualEntryPayload(parsed), /^[0-9a-f]{64}$/);
  assert.notEqual(hashManualEntryPayload(parsed), hashManualEntryPayload({ ...parsed, amount: 121 }));
});

test("a real write creates once with one audit row, replays, and rejects a changed payload", async () => {
  const created = fakeWriteDeps();
  const args = parseArgs({ dryRun: false });
  assert.deepEqual(await runAddManualEntry(caller, args, created.deps), { dryRun: false, created: true, manualEntryId: "entry-1" });
  assert.deepEqual(created.calls.audits, [{
    workspaceId: "workspace-1", clientId: "client-1", idempotencyKey: "bill-2026-12", actorUserId: "user-1",
    tool: "add_manual_entry", payloadSha256: hashManualEntryPayload(args.entry), resultManualEntryId: "entry-1",
  }]);

  const audit = { payloadSha256: hashManualEntryPayload(args.entry), resultManualEntryId: "entry-1" };
  const replay = fakeWriteDeps({ findAudit: async () => audit });
  assert.deepEqual(await runAddManualEntry(caller, args, replay.deps), {
    dryRun: false, created: false, replayed: true, manualEntryId: "entry-1",
  });
  assert.equal(replay.calls.created, 0);
  assert.deepEqual(replay.calls.audits, []);

  const conflict = fakeWriteDeps({ findAudit: async () => audit });
  const changed = parseArgs({ dryRun: false, entry: { ...entry, amount: 99 } });
  await assert.rejects(runAddManualEntry(caller, changed, conflict.deps), new McpToolError(idempotencyConflictMessage));
  assert.equal(conflict.calls.created, 0);
});

test("a write re-checks the grant, surfaces validation messages, and replays after a key race", async () => {
  const revoked = fakeWriteDeps({ hasWriteGrant: async () => false });
  await assert.rejects(runAddManualEntry(caller, parseArgs(), revoked.deps), new McpToolError(writeTurnedOffMessage));
  assert.equal(revoked.calls.created, 0);

  const invalid = fakeWriteDeps({ createEntry: async () => { throw new Error("Selected member does not belong to the current workspace."); } });
  await assert.rejects(
    runAddManualEntry(caller, parseArgs(), invalid.deps),
    new McpToolError("Selected member does not belong to the current workspace."),
  );
  const internal = fakeWriteDeps({ createEntry: async () => { throw new TypeError("internal detail"); } });
  await assert.rejects(runAddManualEntry(caller, parseArgs(), internal.deps), TypeError);

  const args = parseArgs({ dryRun: false });
  let attempts = 0;
  const race = fakeWriteDeps({
    findAudit: async () => (attempts++ === 0 ? null : { payloadSha256: hashManualEntryPayload(args.entry), resultManualEntryId: "entry-0" }),
    insertAudit: async () => {
      throw Object.assign(new Error("Failed query"), {
        cause: { code: "23505", constraint: "mcp_write_audit_workspace_id_client_id_idempotency_key_pk" },
      });
    },
  });
  assert.deepEqual(await runAddManualEntry(caller, args, race.deps), {
    dryRun: false, created: false, replayed: true, manualEntryId: "entry-0",
  });
});

function postMcp(handlers: ReturnType<typeof createMcpHandlers>, method: string, params = {}) {
  return handlers.POST(new Request("https://homebooks.example/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer token" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));
}

test("only write callers see add_manual_entry, and capability lookup failures fall back to read", async () => {
  const authenticate = async () => ({ status: "authenticated", ...caller }) as const;
  const reader = createMcpHandlers({ authenticate, resolveCapabilities: async () => ["read"] });
  const readerTools = (await (await postMcp(reader, "tools/list")).json()).result.tools;
  assert.ok(!readerTools.some((tool: { name: string }) => tool.name === "add_manual_entry"));
  const hidden = await (await postMcp(reader, "tools/call", { name: "add_manual_entry", arguments: { idempotencyKey: "bill-2026-12", entry } })).json();
  assert.equal(hidden.error.code, -32602);

  const writer = createMcpHandlers({ authenticate, resolveCapabilities: async () => ["read", "write"] });
  const writerTool = (await (await postMcp(writer, "tools/list")).json()).result.tools
    .find((tool: { name: string }) => tool.name === "add_manual_entry");
  assert.deepEqual(writerTool.annotations, { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false });
  assert.deepEqual(writerTool.inputSchema.required, ["idempotencyKey", "entry"]);

  const auth = { status: "authenticated", ...caller } as const;
  assert.deepEqual(await resolveMcpCapabilities(auth, async () => { throw new Error("db down"); }), ["read"]);
  assert.deepEqual(await resolveMcpCapabilities(auth, async () => false), ["read"]);
  assert.deepEqual(await resolveMcpCapabilities(auth, async () => true), ["read", "write"]);
});

function withSupabaseMode(t: TestContext) {
  const original = process.env.FINAPP_AUTH_MODE;
  process.env.FINAPP_AUTH_MODE = "supabase";
  t.after(() => {
    if (original === undefined) delete process.env.FINAPP_AUTH_MODE;
    else process.env.FINAPP_AUTH_MODE = original;
  });
}

function fakeRouteDeps(claims: Record<string, unknown>) {
  const calls: string[] = [];
  const grant = { client: { id: "client-1", name: "Assistant", uri: "", logo_uri: "" }, scopes: ["email"], granted_at: "2026-12-01T00:00:00Z" };
  const supabase = {
    auth: {
      getClaims: async () => ({ data: { claims } }),
      oauth: {
        listGrants: async () => ({ data: [grant], error: null }),
        getAuthorizationDetails: async () => ({ data: { authorization_id: "auth-1", client: grant.client }, error: null }),
        approveAuthorization: async () => {
          calls.push("approve");
          return { data: { redirect_url: "https://assistant.example/callback?code=abc" }, error: null };
        },
      },
    },
  } as unknown as Awaited<ReturnType<OAuthRouteDeps["getSupabase"]>>;
  const deps: OAuthRouteDeps = {
    getSupabase: async () => supabase,
    withWorkspaceDb: (fn) => fn(context, {} as DbExecutor),
    withUserDb: (_userId, fn) => fn({} as DbExecutor),
    listWriteGrantClientIds: async () => [],
    setWriteGrant: async (_db, key) => {
      calls.push(`set:${key.clientId}:${key.enabled}`);
    },
    deleteWriteGrants: async (_db, key) => {
      calls.push(`delete:${key.userId}:${key.clientId}`);
    },
  };
  return { deps, calls };
}

function patchGrant(clientId: string) {
  return new Request("https://homebooks.example/api/oauth/grants", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clientId, enabled: true }),
  });
}

test("grants PATCH rejects assistant tokens and unknown clients before changing write access", async (t) => {
  withSupabaseMode(t);
  const assistant = fakeRouteDeps({ sub: "user-1", client_id: "client-1" });
  assert.equal((await createOAuthGrantHandlers(assistant.deps).PATCH(patchGrant("client-1"))).status, 403);

  const browser = fakeRouteDeps({ sub: "user-1" });
  const handlers = createOAuthGrantHandlers(browser.deps);
  assert.equal((await handlers.PATCH(patchGrant("client-2"))).status, 404);
  assert.deepEqual([...assistant.calls, ...browser.calls], []);

  const allowed = await handlers.PATCH(patchGrant("client-1"));
  assert.equal(allowed.status, 200);
  assert.deepEqual(browser.calls, ["set:client-1:true"]);
});

test("approving consent deletes the client's write grants before approving", async (t) => {
  withSupabaseMode(t);
  const { deps, calls } = fakeRouteDeps({ sub: "user-1" });
  const response = await createOAuthDecisionHandler(deps)(new Request("https://homebooks.example/api/oauth/decision", {
    method: "POST",
    body: new URLSearchParams({ authorization_id: "auth-1", decision: "approve" }),
  }));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "https://assistant.example/callback?code=abc");
  assert.deepEqual(calls, ["delete:user-1:client-1", "approve"]);
});
