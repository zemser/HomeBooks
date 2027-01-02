import { createMcpHandlers } from "@/features/mcp/handler";

const handlers = createMcpHandlers();

export const GET = handlers.GET;
export const POST = handlers.POST;
