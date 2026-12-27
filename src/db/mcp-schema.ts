import { char, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { manualEntries, users, workspaces } from "./schema";

export const mcpClientWriteGrants = pgTable(
  "mcp_client_write_grants",
  {
    workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
    userId: uuid("user_id").notNull().references(() => users.id),
    clientId: text("client_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.userId, table.clientId] })],
);

export const mcpWriteAudit = pgTable(
  "mcp_write_audit",
  {
    workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
    clientId: text("client_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    actorUserId: uuid("actor_user_id").notNull().references(() => users.id),
    tool: text("tool").notNull(),
    payloadSha256: char("payload_sha256", { length: 64 }).notNull(),
    resultManualEntryId: uuid("result_manual_entry_id").references(() => manualEntries.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.clientId, table.idempotencyKey] })],
);
