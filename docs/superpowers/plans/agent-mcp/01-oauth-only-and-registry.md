# Slice 1 — OAuth-Only Auth And Tool Registry

Part of [Agent-Friendly MCP Plan](./plan.md).

- **Branch:** `cursor/mcp-oauth-only`
- **Base branch:** `cursor/mcp-agent-plan`

## Goal

`/api/mcp` accepts only Supabase OAuth access tokens issued to an OAuth client, checks them the way Supabase recommends, and serves tools from a registry where each tool declares its capability. The two existing tools keep working with no change in output.

## Behavior

| Request | Today | After |
| --- | --- | --- |
| Static bearer token matching `FINAPP_MCP_TOKEN_SHA256` | 200 | 401 `invalid_token` (env vars no longer read) |
| Browser session JWT (no `client_id` claim) | 200 | 401 `invalid_token` |
| OAuth token whose `iss` is not `${NEXT_PUBLIC_SUPABASE_URL}/auth/v1` | depends on `getUser` | 401 `invalid_token` |
| OAuth token for a revoked grant or ended session | 401 | 401 (live `getUser` check stays) |
| Valid OAuth client token | 200 | 200 |
| Deployment not in Supabase auth mode | static token only | 404 "Unavailable" |

## Files To Change

| File | Change |
| --- | --- |
| `src/features/mcp/oauth.ts` | Delete `getStaticMcpConfig` and the static branch. `McpAuthResult` becomes `{ status: "unavailable" } \| { status: "unauthorized"; tokenProvided: boolean } \| { status: "authenticated"; userId: string; clientId: string }`. `verifySupabaseMcpToken(token)` calls `supabase.auth.getClaims(token)`; rejects unless `claims.iss === authServerUrl`, `claims.role === "authenticated"`, and `typeof claims.client_id === "string" && claims.client_id.length > 0`; then calls `supabase.auth.getUser(token)` and rejects unless `user.id === claims.sub`. Returns `{ userId: claims.sub, clientId: claims.client_id }`. |
| `src/features/mcp/tools.ts` | new. Registry types and the two existing tools (see Interfaces). |
| `src/features/mcp/handler.ts` | new. `createMcpHandlers(deps?: { authenticate?: typeof authenticateMcpRequest; resolveCapabilities?: (auth) => Promise<McpCapability[]> })` returns `{ GET, POST }`. Holds what `route.ts` holds today (origin check, protocol versions, JSON-RPC parsing, `initialize`, `ping`, `tools/list`, `tools/call`). `tools/list` returns only tools whose `capability` is in the caller's capabilities, with `annotations` from the tool. `tools/call` for a tool outside the caller's capabilities returns the same `-32602 "Unknown tool"` as a missing tool. Default `resolveCapabilities` returns `["read"]`. |
| `src/app/api/mcp/route.ts` | Shrinks to `const handlers = createMcpHandlers(); export const GET = handlers.GET; export const POST = handlers.POST;`. Route files may export only HTTP methods and route config, which is why the factory lives in `features/`. |
| `src/features/mcp/workspace.ts` | Rename `runReportTool` to `withMcpReadContext(userId, fn: (context: CurrentWorkspaceContext, db: DbExecutor) => Promise<T>)`: same RLS assertion, same membership query without the `workspaceId` filter, same read-only options. The two report tools call it from `tools.ts`. |
| `src/app/oauth/consent/page.tsx` | No change in this slice. |
| `README.md` | Remove the "static bearer token" subsection and the three `FINAPP_MCP_*` token env vars. Full docs rewrite is slice 4. |

## Interfaces

Produces (later slices rely on these exact names):

```ts
// src/features/mcp/tools.ts
export type McpCapability = "read" | "write";
export type McpCaller = { userId: string; clientId: string };
export type McpTool<Schema extends z.ZodType = z.ZodType> = {
  name: string;
  description: string;
  capability: McpCapability;
  inputSchema: Schema;
  annotations: { readOnlyHint: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint: false };
  run: (caller: McpCaller, args: z.output<Schema>) => Promise<unknown>;
};
export const mcpTools: McpTool[]; // order = order in tools/list
export class McpToolError extends Error {} // message is shown to the caller as is

// src/features/mcp/workspace.ts
export function withMcpReadContext<T>(
  userId: string,
  fn: (context: CurrentWorkspaceContext, db: DbExecutor) => Promise<T>,
): Promise<T>;
```

Tool results stay `{ content: [{ type: "text", text: JSON.stringify(data) }] }`. Errors inside `run` keep today's split: `ZodError` → prettified message; an `McpToolError` (new, exported from `tools.ts`, for user-facing messages such as "Unknown owner or account") → its message; anything else → one generic text, "HomeBooks data unavailable. Check your active workspace membership and database connection."

## Tests

Rewrite `tests/review/homebooks-mcp.test.ts` around `createMcpHandlers({ authenticate, resolveCapabilities })` with a fake `authenticate`, so no test needs a real Supabase project or token:

- [ ] Missing bearer → 401 with `WWW-Authenticate` containing `resource_metadata=`; fake returns `unauthorized, tokenProvided: true` → 401 with `error="invalid_token"`.
- [ ] Cross-origin `Origin` → 403; unsupported `mcp-protocol-version` → 400; non-JSON content type → 415; notification → 202.
- [ ] `tools/list` with `["read"]` lists exactly `compare_months`, `list_report_items` with `readOnlyHint: true`.
- [ ] A fake registry entry with `capability: "write"` is hidden from `tools/list` and `tools/call` returns `-32602` for a `["read"]` caller, and is listed for a `["read", "write"]` caller.
- [ ] `verifySupabaseMcpToken` unit tests with a stubbed client (export a `createMcpAuthClient` seam from `oauth.ts` or pass the client in): rejects missing `client_id`, wrong `iss`, `getUser` error, `sub` mismatch; accepts a well-formed claim set.
- [ ] Static token env vars set → still 401 (guards against reintroduction).
- [ ] Keep the existing `compareReports`, `comparisonMonths`, `listItems`, and protected-resource-metadata tests unchanged.

## Done Means

- Gates pass; `test:review` shows the new MCP tests passing.
- The builder ran `next start` locally in Supabase auth mode (or dev mode if no Supabase project is available) and confirmed with `curl`: no token → 401 with the metadata challenge; garbage token → 401 `invalid_token`; `/.well-known/oauth-protected-resource/api/mcp` → 200 JSON. If a Supabase project with OAuth 2.1 Server is available, an MCP client connects and `compare_months` returns data; otherwise the PR says the OAuth flow was not verified end to end.
