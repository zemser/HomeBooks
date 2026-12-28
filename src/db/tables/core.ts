import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  char,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { timestamps, type ValuationPolicy } from "./columns";

export const importTypeEnum = pgEnum("import_type", ["bank", "investment"]);
export const fileKindEnum = pgEnum("file_kind", ["csv", "xlsx"]);
export const importStatusEnum = pgEnum("import_status", [
  "uploaded",
  "processing",
  "completed",
  "failed",
]);
export const classificationTypeEnum = pgEnum("classification_type", [
  "personal",
  "shared",
  "income",
  "transfer",
  "ignore",
]);
export const eventKindEnum = pgEnum("event_kind", ["expense", "income"]);
export const categoryApplicabilityEnum = pgEnum("category_applicability", [
  "expense",
  "income",
  "both",
]);
export const sourceTypeEnum = pgEnum("source_type", ["transaction", "manual", "recurring"]);
export const reportingModeEnum = pgEnum("reporting_mode", [
  "payment_date",
  "allocated_period",
]);
export const allocationMethodEnum = pgEnum("allocation_method", [
  "single_month",
  "equal_split",
  "manual_split",
]);
export const splitModeEnum = pgEnum("split_mode", ["equal", "percentage", "fixed"]);
export const settlementStatusEnum = pgEnum("settlement_status", ["open", "settled", "ignored"]);
export const periodTypeEnum = pgEnum("period_type", ["month", "quarter", "year", "rolling_12m"]);
export const normalizationModeEnum = pgEnum("normalization_mode", [
  "monthly_average",
  "fixed_rate",
  "none",
]);
export const ruleMatchTypeEnum = pgEnum("rule_match_type", ["contains", "regex", "exact"]);
export const decisionSourceEnum = pgEnum("decision_source", [
  "rule",
  "user",
  "system_default",
]);
export const manualEntrySourceTypeEnum = pgEnum("manual_entry_source_type", [
  "one_time_manual",
  "recurring_generated",
]);
export const manualEntryOverrideTypeEnum = pgEnum("manual_entry_override_type", [
  "amount",
  "date",
  "category",
  "payer",
  "skip",
]);
export const investmentActivityTypeEnum = pgEnum("investment_activity_type", [
  "buy",
  "sell",
  "dividend",
  "fee",
  "cash_in",
  "cash_out",
]);
export const assetTypeEnum = pgEnum("asset_type", [
  "cash",
  "index",
  "stock",
  "fund",
  "bond",
  "other",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  ...timestamps,
});

export const workspaces = pgTable("workspaces", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  fxPolicy: text("fx_policy").$type<ValuationPolicy>().notNull().default("legacy"),
    baseCurrency: char("base_currency", { length: 3 }).notNull(),
  countryCode: char("country_code", { length: 2 }),
  ...timestamps,
});

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    role: text("role").notNull(),
    displayNameOverride: text("display_name_override"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (table) => ({
    workspaceUserUnique: unique().on(table.workspaceId, table.userId),
  }),
);

export const workspaceInvites = pgTable(
  "workspace_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    invitedEmail: text("invited_email").notNull(),
    invitedByUserId: uuid("invited_by_user_id")
      .notNull()
      .references(() => users.id),
    role: text("role").notNull().default("member"),
    status: text("status").notNull().default("pending"),
    workspaceNameSnapshot: text("workspace_name_snapshot").notNull(),
    invitedByDisplayName: text("invited_by_display_name").notNull(),
    acceptedByUserId: uuid("accepted_by_user_id").references(() => users.id),
    ...timestamps,
  },
  (table) => ({
    pendingEmailUnique: uniqueIndex("workspace_invites_pending_email_unique")
      .on(table.workspaceId, table.invitedEmail)
      .where(sql`${table.status} = 'pending'`),
    emailStatusIdx: index("workspace_invites_email_status_idx").on(
      table.invitedEmail,
      table.status,
    ),
    workspaceCreatedIdx: index("workspace_invites_workspace_created_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
    statusCheck: check(
      "workspace_invites_status_check",
      sql`${table.status} in ('pending', 'accepted', 'declined', 'revoked')`,
    ),
    roleCheck: check(
      "workspace_invites_role_check",
      sql`${table.role} in ('owner', 'member')`,
    ),
    emailLowerCheck: check(
      "workspace_invites_email_lower_check",
      sql`${table.invitedEmail} = lower(${table.invitedEmail})`,
    ),
  }),
);

export const workspaceCategories = pgTable(
  "workspace_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    name: text("name").notNull(),
    canonicalName: text("canonical_name").notNull(),
    parentCategoryId: uuid("parent_category_id").references(
      (): AnyPgColumn => workspaceCategories.id,
      { onDelete: "set null" },
    ),
    applicability: categoryApplicabilityEnum("applicability").notNull().default("both"),
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    icon: text("icon"),
    color: text("color"),
    ...timestamps,
  },
  (table) => ({
    workspaceCanonicalUnique: unique("workspace_categories_workspace_canonical_unique").on(
      table.workspaceId,
      table.canonicalName,
    ),
    workspaceCreatedIdx: index("workspace_categories_workspace_created_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
    workspaceSortIdx: index("workspace_categories_workspace_sort_idx").on(
      table.workspaceId,
      table.active,
      table.sortOrder,
    ),
  }),
);
