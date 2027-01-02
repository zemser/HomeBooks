import { z } from "zod/v4";

import { authenticateMcpRequest, buildMcpWwwAuthenticateHeader, type McpAuthResult } from "./oauth";
import { mcpTools, McpToolError, type McpCapability, type McpTool } from "./tools";
import { withMcpReadContext } from "./workspace";
import { hasMcpWriteGrant } from "./write-grants";

type AuthenticatedMcpRequest = Extract<McpAuthResult, { status: "authenticated" }>;

type McpHandlerDeps = {
  authenticate?: typeof authenticateMcpRequest;
  resolveCapabilities?: (auth: AuthenticatedMcpRequest) => Promise<McpCapability[]>;
  tools?: McpTool[];
};

const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
const requestSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number().int()]).optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

const noStore = { "Cache-Control": "no-store" };
const unavailableMessage =
  "HomeBooks data unavailable. Check your active workspace membership and database connection.";

function failure(status: number, message: string, code = -32600, id: string | number | null = null) {
  return Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status, headers: noStore });
}

function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return origin === null || origin === new URL(request.url).origin;
}

function unauthorized(request: Request, tokenProvided: boolean) {
  return new Response(null, {
    status: 401,
    headers: {
      ...noStore,
      "WWW-Authenticate": buildMcpWwwAuthenticateHeader(request.url, {
        invalidToken: tokenProvided,
      }),
    },
  });
}

function lookupMcpWriteGrant({ userId, clientId }: AuthenticatedMcpRequest) {
  return withMcpReadContext(userId, (context, db) =>
    hasMcpWriteGrant(db, { workspaceId: context.workspaceId, userId, clientId }),
  );
}

export async function resolveMcpCapabilities(
  auth: AuthenticatedMcpRequest,
  hasWriteGrant: (auth: AuthenticatedMcpRequest) => Promise<boolean> = lookupMcpWriteGrant,
): Promise<McpCapability[]> {
  try {
    return (await hasWriteGrant(auth)) ? ["read", "write"] : ["read"];
  } catch {
    return ["read"];
  }
}

function describeToolError(error: unknown) {
  if (error instanceof z.ZodError) return z.prettifyError(error);
  if (error instanceof McpToolError) return error.message;
  return unavailableMessage;
}

export function createMcpHandlers({
  authenticate = authenticateMcpRequest,
  resolveCapabilities = resolveMcpCapabilities,
  tools = mcpTools,
}: McpHandlerDeps = {}) {
  async function authorize(request: Request): Promise<Response | AuthenticatedMcpRequest> {
    if (!checkOrigin(request)) return failure(403, "Forbidden");
    const auth = await authenticate(request);
    if (auth.status === "unavailable") return failure(404, "Unavailable");
    if (auth.status === "unauthorized") return unauthorized(request, auth.tokenProvided);
    return auth;
  }

  async function findCallableTools(auth: AuthenticatedMcpRequest) {
    const capabilities = await resolveCapabilities(auth);
    return tools.filter((tool) => capabilities.includes(tool.capability));
  }

  async function GET(request: Request) {
    const auth = await authorize(request);
    if (auth instanceof Response) return auth;
    return new Response(null, { status: 405, headers: { ...noStore, Allow: "POST" } });
  }

  async function POST(request: Request) {
    const auth = await authorize(request);
    if (auth instanceof Response) return auth;

    const version = request.headers.get("mcp-protocol-version");
    if (version && !versions.includes(version)) return failure(400, "Unsupported MCP protocol version");
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      return failure(415, "Expected application/json");
    }
    const parsed = requestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return failure(400, "Invalid JSON-RPC request");
    const { method, id, params } = parsed.data;
    if (id === undefined) {
      return method.startsWith("notifications/")
        ? new Response(null, { status: 202, headers: noStore })
        : failure(400, "Request id required");
    }
    const reply = (result: unknown) => Response.json({ jsonrpc: "2.0", id, result }, { headers: noStore });
    switch (method) {
      case "initialize":
        return reply({
          protocolVersion: versions.find((v) => v === params?.protocolVersion) ?? versions[0],
          capabilities: { tools: {} },
          serverInfo: { name: "HomeBooks", version: "1.0.0" },
        });
      case "ping":
        return reply({});
      case "tools/list":
        return reply({
          tools: (await findCallableTools(auth)).map(({ name, description, inputSchema, annotations }) => ({
            name,
            description,
            inputSchema: z.toJSONSchema(inputSchema, { io: "input" }),
            annotations,
          })),
        });
      case "tools/call": {
        const tool = (await findCallableTools(auth)).find((entry) => entry.name === params?.name);
        if (!tool) return failure(200, "Unknown tool", -32602, id);
        try {
          const args = tool.inputSchema.parse(params?.arguments ?? {});
          const data = await tool.run({ userId: auth.userId, clientId: auth.clientId }, args);
          return reply({ content: [{ type: "text", text: JSON.stringify(data) }] });
        } catch (error) {
          return reply({ isError: true, content: [{ type: "text", text: describeToolError(error) }] });
        }
      }
      default:
        return failure(200, "Method not found", -32601, id);
    }
  }

  return { GET, POST };
}
