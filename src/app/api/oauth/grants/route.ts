import { createOAuthGrantHandlers } from "@/features/mcp/oauth-routes";

const handlers = createOAuthGrantHandlers();

export const GET = handlers.GET;
export const PATCH = handlers.PATCH;
export const DELETE = handlers.DELETE;
