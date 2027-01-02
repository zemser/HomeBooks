import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { z } from "zod/v4";
import {
  GET as getRootProtectedResourceMetadata,
  OPTIONS as optionsRootProtectedResourceMetadata,
} from "../../src/app/.well-known/oauth-protected-resource/route";
import {
  GET as getMcpProtectedResourceMetadata,
  OPTIONS as optionsMcpProtectedResourceMetadata,
} from "../../src/app/.well-known/oauth-protected-resource/api/mcp/route";
import { GET, POST } from "../../src/app/api/mcp/route";
import { createMcpHandlers } from "../../src/features/mcp/handler";
import { mcpTools, McpToolError, type McpTool } from "../../src/features/mcp/tools";
import { compareReports, comparisonMonths, itemsArgs, listItems } from "../../src/features/mcp/reports";
import type { MonthlyReportData, MonthlyReportLineItem } from "../../src/features/reporting/monthly-report";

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
const caller = { status: "authenticated", userId: "user-1", clientId: "client-1" } as const;

function postMcp(
  handlers: ReturnType<typeof createMcpHandlers>,
  method: string,
  params = {},
  headers: Record<string, string> = {},
  id: number | null = 1,
) {
  return handlers.POST(
    new Request("https://homebooks.example/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer token", ...headers },
      body: JSON.stringify({ jsonrpc: "2.0", ...(id === null ? {} : { id }), method, params }),
    }),
  );
}

const writeTool: McpTool = {
  name: "write_example",
  description: "Example write tool",
  capability: "write",
  inputSchema: z.object({}).strict(),
  annotations: { readOnlyHint: false, openWorldHint: false },
  run: async (toolCaller) => ({ calledBy: toolCaller.clientId }),
};

test("MCP challenges unauthenticated callers with protected resource metadata", async (t) => {
  withEnv(t, supabaseEnv);
  const missing = createMcpHandlers({ authenticate: async () => ({ status: "unauthorized", tokenProvided: false }) });
  const missingResponse = await postMcp(missing, "tools/list");
  assert.equal(missingResponse.status, 401);
  assert.match(missingResponse.headers.get("www-authenticate") ?? "", /resource_metadata="/);
  assert.doesNotMatch(missingResponse.headers.get("www-authenticate") ?? "", /invalid_token/);

  const invalid = createMcpHandlers({ authenticate: async () => ({ status: "unauthorized", tokenProvided: true }) });
  const invalidResponse = await postMcp(invalid, "tools/list");
  assert.equal(invalidResponse.status, 401);
  assert.match(invalidResponse.headers.get("www-authenticate") ?? "", /error="invalid_token"/);
  assert.equal((await invalid.GET(new Request("https://homebooks.example/api/mcp"))).status, 401);

  const unavailable = createMcpHandlers({ authenticate: async () => ({ status: "unavailable" }) });
  assert.equal((await postMcp(unavailable, "tools/list")).status, 404);
});

test("MCP enforces origin, protocol version, content type and JSON-RPC framing", async () => {
  const handlers = createMcpHandlers({ authenticate: async () => caller });
  assert.equal((await postMcp(handlers, "tools/list", {}, { origin: "https://elsewhere.example" })).status, 403);
  assert.equal((await postMcp(handlers, "tools/list", {}, { "mcp-protocol-version": "1999-01-01" })).status, 400);
  assert.equal((await postMcp(handlers, "tools/list", {}, { "content-type": "text/plain" })).status, 415);
  assert.equal((await postMcp(handlers, "notifications/initialized", {}, {}, null)).status, 202);
  const init = await (await postMcp(handlers, "initialize", { protocolVersion: "2025-06-18" })).json();
  assert.equal(init.result.protocolVersion, "2025-06-18");
  assert.equal((await (await postMcp(handlers, "unknown/method")).json()).error.code, -32601);
  const get = await handlers.GET(new Request("https://homebooks.example/api/mcp"));
  assert.equal(get.status, 405);
  assert.equal(get.headers.get("allow"), "POST");
});

test("MCP lists only the read-only report tools for a read caller", async () => {
  const handlers = createMcpHandlers({ authenticate: async () => caller, resolveCapabilities: async () => ["read"] });
  const response = await postMcp(handlers, "tools/list");
  assert.equal(response.headers.get("cache-control"), "no-store");
  const { result } = await response.json();
  assert.deepEqual(
    result.tools.map((tool: { name: string }) => tool.name),
    ["compare_months", "list_report_items", "list_accounts", "get_portfolio", "get_completeness"],
  );
  for (const tool of result.tools) {
    assert.deepEqual(tool.annotations, { readOnlyHint: true, openWorldHint: false });
  }
  assert.deepEqual(result.tools[1].inputSchema.required, ["month"]);
  for (const args of [{ month: "2026-13" }, { workspaceId: "other" }]) {
    const invalid = await (await postMcp(handlers, "tools/call", { name: "compare_months", arguments: args })).json();
    assert.equal(invalid.result.isError, true);
    assert.doesNotMatch(invalid.result.content[0].text, /database connection/);
  }
  assert.equal((await (await postMcp(handlers, "tools/call", { name: "delete_transaction" })).json()).error.code, -32602);
});

test("MCP hides write tools from read callers and serves them to write callers", async () => {
  const tools = [...mcpTools, writeTool];
  const reader = createMcpHandlers({ authenticate: async () => caller, tools });
  const readerList = (await (await postMcp(reader, "tools/list")).json()).result.tools;
  assert.ok(!readerList.some((tool: { name: string }) => tool.name === "write_example"));
  const hidden = await (await postMcp(reader, "tools/call", { name: "write_example" })).json();
  const missing = await (await postMcp(reader, "tools/call", { name: "no_such_tool" })).json();
  assert.deepEqual(hidden.error, { code: -32602, message: "Unknown tool" });
  assert.deepEqual(hidden.error, missing.error);

  const writer = createMcpHandlers({
    authenticate: async () => caller,
    resolveCapabilities: async () => ["read", "write"],
    tools,
  });
  const writerList = (await (await postMcp(writer, "tools/list")).json()).result.tools;
  assert.deepEqual(
    writerList.map((tool: { name: string }) => tool.name),
    ["compare_months", "list_report_items", "list_accounts", "get_portfolio", "get_completeness", "add_manual_entry", "write_example"],
  );
  assert.deepEqual(writerList.at(-1).annotations, { readOnlyHint: false, openWorldHint: false });
  const called = await (await postMcp(writer, "tools/call", { name: "write_example" })).json();
  assert.deepEqual(JSON.parse(called.result.content[0].text), { calledBy: "client-1" });
});

test("MCP shows tool errors as user-facing text or one generic message", async () => {
  const failingTool = (error: Error): McpTool => ({ ...writeTool, capability: "read", run: async () => { throw error; } });
  for (const [error, expected] of [
    [new McpToolError("Unknown owner or account"), "Unknown owner or account"],
    [new Error("connection refused at db.internal"), "HomeBooks data unavailable. Check your active workspace membership and database connection."],
  ] as const) {
    const handlers = createMcpHandlers({ authenticate: async () => caller, tools: [failingTool(error)] });
    const { result } = await (await postMcp(handlers, "tools/call", { name: "write_example" })).json();
    assert.equal(result.isError, true);
    assert.equal(result.content[0].text, expected);
  }
});

test("MCP advertises RFC 9728 metadata and challenges missing or invalid bearer tokens", async (t) => {
  withEnv(t, {
    FINAPP_AUTH_MODE: "supabase",
    NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co/",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  });

  t.mock.method(globalThis, "fetch", async () => Response.json({ message: "Invalid JWT" }, { status: 401 }));

  // Both well-known paths return RFC 9728 metadata with CORS headers.
  for (const [metadataHandler, optionsHandler, path] of [
    [
      getRootProtectedResourceMetadata,
      optionsRootProtectedResourceMetadata,
      "https://homebooks.example/.well-known/oauth-protected-resource",
    ],
    [
      getMcpProtectedResourceMetadata,
      optionsMcpProtectedResourceMetadata,
      "https://homebooks.example/.well-known/oauth-protected-resource/api/mcp",
    ],
  ] as const) {
    const preflight = optionsHandler();
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "*");

    const response = await metadataHandler(new Request(path));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    assert.deepEqual(await response.json(), {
      resource: "https://homebooks.example/api/mcp",
      authorization_servers: ["https://project.supabase.co/auth/v1"],
      bearer_methods_supported: ["header"],
      scopes_supported: ["email"],
      resource_name: "HomeBooks",
    });
  }

  // Unauthenticated GET and POST return 401 with resource_metadata challenge.
  const unauthGet = await GET(new Request("https://homebooks.example/api/mcp"));
  assert.equal(unauthGet.status, 401);
  assert.equal(
    unauthGet.headers.get("www-authenticate"),
    'Bearer resource_metadata="https://homebooks.example/.well-known/oauth-protected-resource/api/mcp", scope="email"',
  );

  const invalidPost = await POST(
    new Request("https://homebooks.example/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer revoked-or-invalid-jwt",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }),
  );
  assert.equal(invalidPost.status, 401);
  assert.equal(
    invalidPost.headers.get("www-authenticate"),
    'Bearer resource_metadata="https://homebooks.example/.well-known/oauth-protected-resource/api/mcp", scope="email", error="invalid_token"',
  );
});

test("Protected Resource Metadata returns 404 outside Supabase auth mode", async (t) => {
  withEnv(t, { FINAPP_AUTH_MODE: "dev" });
  const response = await getMcpProtectedResourceMetadata(
    new Request("https://homebooks.example/.well-known/oauth-protected-resource/api/mcp"),
  );
  assert.equal(response.status, 404);
});

function sampleReport(month: string, category: string, spend: number): MonthlyReportData {
  return {
    summary: {
      selectedMonth: month + "-01",
      reportingMode: "payment_date",
      workspaceCurrency: "ILS",
      incomeTotal: 0,
      expenseTotal: spend,
      savingsTotal: -spend,
      importedTransactionCount: 2,
      manualEntryCount: 0,
    },
    completeness: {
      month,
      status: "in_progress",
      importedTransactionCount: 2,
      reviewedTransactionCount: 1,
      pendingTransactionCount: 1,
      reportableTransactionCount: 1,
      excludedTransactionCount: 0,
      manualEntryCount: 0,
    },
    categoryScopeBreakdown: [{ categoryId: null, category, expenseTotal: spend, amounts: [], itemCount: 1 }],
    sliceMetadata: { members: [], categories: [] },
    spendingScopes: [],
    memberIncome: [],
    categoryBreakdown: [],
    memberBreakdown: [],
    lineItems: [],
  };
}

test("December rollover, closed and new categories, decimals and review state", () => {
  assert.deepEqual(comparisonMonths("2026-01"), { previous: "2025-12", current: "2026-01" });
  const diff = compareReports(sampleReport("2025-12", "Dining", 0.1), sampleReport("2026-01", "Housing", 0.3));
  assert.equal(diff.change.spending, 0.2);
  assert.equal(diff.current.completeness.pendingTransactionCount, 1);
  assert.deepEqual(
    diff.spendingByCategory.map((c) => [c.categoryKey, c.change]),
    [
      ["uncatalogued:Housing", 0.3],
      ["uncatalogued:Dining", -0.1],
    ],
  );
});

test("category evidence preserves allocation amount, source-month link and stable paging", () => {
  const report = sampleReport("2026-06", "Housing", 30);
  const row: MonthlyReportLineItem = {
    id: "b",
    sourceKind: "imported_transaction",
    sourceRecordId: "tx",
    sourceEventDate: "2026-08-15",
    sourceNormalizedAmount: 60,
    title: "Bill",
    eventDate: "2026-06-01",
    direction: "expense",
    normalizedAmount: 30,
    workspaceCurrency: "ILS",
    classificationType: "shared",
    category: "Housing",
    categoryId: null,
    memberId: null,
    memberName: null,
    personalOwnerName: null,
    paidByName: null,
    receivedByName: null,
    fxDetails: null,
  };
  report.lineItems = [
    row,
    { ...row, id: "a", sourceKind: "one_time_manual" },
    { ...row, id: "c", category: "Dining" },
    { ...row, id: "d", direction: "income", classificationType: "income" },
  ];
  const args = itemsArgs.parse({
    month: "2026-06",
    mode: "allocated_period",
    categoryKey: "uncatalogued:Housing",
    limit: 1,
  });
  const first = listItems(report, args);
  assert.equal(first.totalRows, 2);
  assert.equal(first.items[0].id, "a");
  assert.equal(first.items[0].historyPath, null);
  const last = listItems(report, { ...args, offset: first.nextOffset! });
  assert.equal(last.nextOffset, null);
  assert.equal(last.items[0].amount, 30);
  assert.equal(last.items[0].historyPath, "/transactions/all?transactionId=tx&month=2026-08");
});
