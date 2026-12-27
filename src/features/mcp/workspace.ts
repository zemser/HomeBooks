import { and, desc, eq, sql } from "drizzle-orm";
import { withDbTransaction, type DbExecutor } from "@/db";
import { workspaceMembers, workspaces } from "@/db/schema";
import type { CurrentWorkspaceContext } from "@/features/workspaces/current-context";

export async function withMcpReadContext<T>(
  userId: string,
  fn: (context: CurrentWorkspaceContext, db: DbExecutor) => Promise<T>,
): Promise<T> {
  return withDbTransaction(
    userId,
    async (db) => {
      const security = await db.execute(
        sql`select row_security_active('public.workspace_members') as active`,
      );
      if (security.rows[0]?.active !== true) throw new Error("Workspace RLS is required");
      const [context] = await db
        .select({
          userId: workspaceMembers.userId,
          memberId: workspaceMembers.id,
          workspaceId: workspaces.id,
          baseCurrency: workspaces.baseCurrency,
          fxPolicy: workspaces.fxPolicy,
        })
        .from(workspaceMembers)
        .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
        .where(and(eq(workspaceMembers.userId, userId), eq(workspaceMembers.isActive, true)))
        .orderBy(desc(workspaceMembers.createdAt))
        .limit(1);
      if (!context) throw new Error("Membership unavailable");
      return fn(context, db);
    },
    {
      readOnly: true,
      connectionString: process.env.FINAPP_MCP_DATABASE_URL,
      ca: process.env.FINAPP_MCP_DATABASE_CA,
    },
  );
}
