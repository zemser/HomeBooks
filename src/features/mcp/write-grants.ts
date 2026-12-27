import { and, eq } from "drizzle-orm";

import type { DbExecutor } from "@/db";
import { mcpClientWriteGrants } from "@/db/mcp-schema";

export type McpWriteGrantKey = { workspaceId: string; userId: string; clientId: string };

function matchesGrant({ workspaceId, userId, clientId }: McpWriteGrantKey) {
  return and(
    eq(mcpClientWriteGrants.workspaceId, workspaceId),
    eq(mcpClientWriteGrants.userId, userId),
    eq(mcpClientWriteGrants.clientId, clientId),
  );
}

export async function hasMcpWriteGrant(db: DbExecutor, key: McpWriteGrantKey) {
  const [grant] = await db
    .select({ clientId: mcpClientWriteGrants.clientId })
    .from(mcpClientWriteGrants)
    .where(matchesGrant(key))
    .limit(1);
  return grant !== undefined;
}

export async function setMcpWriteGrant(
  db: DbExecutor,
  { enabled, ...key }: McpWriteGrantKey & { enabled: boolean },
) {
  if (enabled) {
    await db.insert(mcpClientWriteGrants).values(key).onConflictDoNothing();
  } else {
    await db.delete(mcpClientWriteGrants).where(matchesGrant(key));
  }
}

export async function deleteMcpWriteGrants(
  db: DbExecutor,
  { userId, clientId }: Omit<McpWriteGrantKey, "workspaceId">,
) {
  await db
    .delete(mcpClientWriteGrants)
    .where(and(eq(mcpClientWriteGrants.userId, userId), eq(mcpClientWriteGrants.clientId, clientId)));
}

export async function listMcpWriteGrantClientIds(
  db: DbExecutor,
  { workspaceId, userId }: Omit<McpWriteGrantKey, "clientId">,
) {
  const grants = await db
    .select({ clientId: mcpClientWriteGrants.clientId })
    .from(mcpClientWriteGrants)
    .where(and(eq(mcpClientWriteGrants.workspaceId, workspaceId), eq(mcpClientWriteGrants.userId, userId)));
  return grants.map((grant) => grant.clientId);
}
