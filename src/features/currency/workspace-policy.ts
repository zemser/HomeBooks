import { eq, sql } from "drizzle-orm";
import type { DbExecutor } from "@/db";
import { workspaces, type ValuationPolicy } from "@/db/schema";

// Call inside the caller's transaction. Repairers share the lock; rollout waits
// for active pages before changing the policy. Workspace reads still use member RLS.
function policyLockKey(workspaceId: string) {
  return sql`hashtext('household_fx_policy'), hashtext(${workspaceId}::uuid::text)`;
}

export async function readFxPolicyForRepair(tx: DbExecutor, workspaceId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock_shared(${policyLockKey(workspaceId)})`);
  const [workspace] = await tx.select({ policy: workspaces.fxPolicy }).from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  return workspace?.policy;
}

export async function setWorkspaceFxPolicy(tx: DbExecutor, workspaceId: string, policy: ValuationPolicy) {
  await tx.execute(sql`select pg_advisory_xact_lock(${policyLockKey(workspaceId)})`);
  return tx.update(workspaces).set({ fxPolicy: policy }).where(eq(workspaces.id, workspaceId))
    .returning({ id: workspaces.id });
}
