import { randomUUID } from "node:crypto";
import process from "node:process";

import pg from "pg";

import "./load-env.mjs";

const databaseUrl = process.env.DATABASE_URL;
const bypassUsers = new Set([
  "postgres",
  "service_role",
  "supabase_admin",
  "supabase_auth_admin",
  "supabase_storage_admin",
]);

if (!databaseUrl) {
  console.log("MCP write RLS test skipped: DATABASE_URL is not set.");
  process.exit(0);
}

if (bypassUsers.has(new URL(databaseUrl).username)) {
  throw new Error("Refusing the MCP write RLS test against a bypass database role.");
}

const client = new pg.Client({ connectionString: databaseUrl });
const suffix = randomUUID().slice(0, 8);
const auditSha = "0".repeat(64);

async function expect(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`ok - ${message}`);
}

async function actAs(userId) {
  await client.query("select set_config('app.current_user_id', $1, true)", [userId]);
}

async function isRejected(sql, params) {
  await client.query("savepoint attempt");
  try {
    const result = await client.query(sql, params);
    await client.query("release savepoint attempt");
    return result.rowCount === 0;
  } catch {
    await client.query("rollback to savepoint attempt");
    return true;
  }
}

async function seedHousehold(label) {
  const ownerId = randomUUID();
  const workspaceId = randomUUID();
  await actAs(ownerId);
  await client.query("insert into users (id, email, display_name) values ($1, $2, $3)", [
    ownerId, `mcp-rls-${label}-${suffix}@example.test`, `MCP RLS ${label}`,
  ]);
  await client.query(
    "insert into workspaces (id, name, base_currency, country_code) values ($1, $2, 'ILS', 'IL')",
    [workspaceId, `MCP RLS ${label} ${suffix}`],
  );
  await client.query(
    "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'owner')",
    [workspaceId, ownerId],
  );
  return { ownerId, workspaceId };
}

async function insertGrant(userId, workspaceId, clientId) {
  await actAs(userId);
  await client.query(
    "insert into mcp_client_write_grants (workspace_id, user_id, client_id) values ($1, $2, $3)",
    [workspaceId, userId, clientId],
  );
}

async function insertAudit(userId, workspaceId, clientId) {
  await actAs(userId);
  await client.query(
    `insert into mcp_write_audit (workspace_id, client_id, idempotency_key, actor_user_id, tool, payload_sha256)
     values ($1, $2, $3, $4, 'add_manual_entry', $5)`,
    [workspaceId, clientId, `key-${suffix}`, userId, auditSha],
  );
}

async function count(sql, params) {
  return (await client.query(sql, params)).rowCount;
}

async function main() {
  await client.connect();
  await client.query("begin");
  try {
    const security = await client.query(`select current_user as role,
      row_security_active('public.workspace_members') as members,
      row_security_active('public.mcp_client_write_grants') as grants,
      row_security_active('public.mcp_write_audit') as audit`);
    const { role, members, grants, audit } = security.rows[0];
    await expect(members && grants && audit, `RLS is active for ${role} on workspace_members and both MCP tables`);

    const first = await seedHousehold("first");
    const second = await seedHousehold("second");
    const peerId = randomUUID();
    await actAs(first.ownerId);
    await client.query("insert into users (id, email, display_name) values ($1, $2, 'MCP RLS peer')", [
      peerId, `mcp-rls-peer-${suffix}@example.test`,
    ]);
    await client.query(
      "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'member')",
      [first.workspaceId, peerId],
    );

    await insertGrant(first.ownerId, first.workspaceId, "client-first");
    await insertGrant(peerId, first.workspaceId, "client-peer");
    await insertGrant(second.ownerId, second.workspaceId, "client-second");
    await insertAudit(first.ownerId, first.workspaceId, "client-first");
    await insertAudit(second.ownerId, second.workspaceId, "client-second");

    await actAs(first.ownerId);
    const grantsIn = (workspaceId) => count("select 1 from mcp_client_write_grants where workspace_id = $1", [workspaceId]);
    const auditIn = (workspaceId) => count("select 1 from mcp_write_audit where workspace_id = $1", [workspaceId]);
    await expect(await grantsIn(second.workspaceId) === 0, "a member of workspace A cannot read workspace B write grants");
    await expect(await auditIn(second.workspaceId) === 0, "a member of workspace A cannot read workspace B audit rows");
    await expect(
      await count("select 1 from mcp_client_write_grants where user_id = $1", [peerId]) === 0,
      "a member cannot read another member's write grants in the same workspace",
    );
    await expect(await grantsIn(first.workspaceId) === 1, "a member reads only their own write grant");
    await expect(await auditIn(first.workspaceId) === 1, "a member reads their workspace audit rows");

    const grantSql = "insert into mcp_client_write_grants (workspace_id, user_id, client_id) values ($1, $2, 'client-x')";
    await expect(await isRejected(grantSql, [second.workspaceId, first.ownerId]), "a member cannot grant write in another workspace");
    await expect(await isRejected(grantSql, [first.workspaceId, peerId]), "a member cannot grant write for another member");
    await expect(
      await isRejected("delete from mcp_client_write_grants where user_id = $1", [peerId]),
      "a member cannot delete another member's write grant",
    );

    const auditSql = `insert into mcp_write_audit (workspace_id, client_id, idempotency_key, actor_user_id, tool, payload_sha256)
      values ($1, 'client-x', $2, $3, 'add_manual_entry', $4)`;
    await expect(
      await isRejected(auditSql, [first.workspaceId, `peer-${suffix}`, peerId, auditSha]),
      "a member cannot write audit rows as another user",
    );
    await expect(
      await isRejected(auditSql, [second.workspaceId, `other-${suffix}`, first.ownerId, auditSha]),
      "a member cannot write audit rows in another workspace",
    );
    await expect(
      await isRejected("update mcp_write_audit set tool = 'changed' where workspace_id = $1", [first.workspaceId]),
      "audit rows cannot be updated",
    );
    await expect(
      await isRejected("delete from mcp_write_audit where workspace_id = $1", [first.workspaceId]),
      "audit rows cannot be deleted",
    );
    await expect(await auditIn(first.workspaceId) === 1, "the audit row is unchanged");

    await actAs(peerId);
    await expect(await auditIn(first.workspaceId) === 1, "another active member reads the workspace audit rows");
  } finally {
    await client.query("rollback");
  }
  console.log("MCP write grant and audit RLS tests passed.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => client.end());
