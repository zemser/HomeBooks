import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  date,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { timestamps, valuationColumns } from "./columns";
import { classificationTypeEnum, eventKindEnum, sourceTypeEnum, reportingModeEnum, allocationMethodEnum, splitModeEnum, settlementStatusEnum, normalizationModeEnum, manualEntrySourceTypeEnum, manualEntryOverrideTypeEnum, workspaces, workspaceMembers, workspaceCategories } from "./core";

export const expenseEvents = pgTable(
  "expense_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    sourceType: sourceTypeEnum("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    eventKind: eventKindEnum("event_kind").notNull(),
    title: text("title").notNull(),
    totalAmount: numeric("total_amount", { precision: 18, scale: 6 }).notNull(),
    workspaceCurrency: char("workspace_currency", { length: 3 }).notNull(),
    classificationType: classificationTypeEnum("classification_type").notNull(),
    payerMemberId: uuid("payer_member_id").references(() => workspaceMembers.id),
    personalOwnerMemberId: uuid("personal_owner_member_id").references(() => workspaceMembers.id),
    receivedByMemberId: uuid("received_by_member_id").references(() => workspaceMembers.id),
    splitForSettlement: boolean("split_for_settlement").notNull().default(false),
    category: text("category"),
    categoryId: uuid("category_id").references(() => workspaceCategories.id, {
      onDelete: "set null",
    }),
    reportingMode: reportingModeEnum("reporting_mode").notNull(),
    ...timestamps,
  },
  (table) => ({
    workspaceEventKindCategoryIdx: index("expense_events_workspace_kind_category_idx").on(
      table.workspaceId,
      table.eventKind,
      table.category,
    ),
    workspaceReportingModeIdx: index("expense_events_workspace_reporting_mode_idx").on(
      table.workspaceId,
      table.reportingMode,
    ),
    memberAttributionCheck: check(
      "expense_events_member_attribution_check",
      sql`(
        (
          ${table.classificationType} = 'personal'
          AND ${table.personalOwnerMemberId} IS NOT NULL
          AND ${table.receivedByMemberId} IS NULL
        )
        OR (
          ${table.classificationType} = 'shared'
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.receivedByMemberId} IS NULL
        )
        OR (
          ${table.classificationType} = 'income'
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.payerMemberId} IS NULL
        )
        OR (
          ${table.classificationType} IN ('transfer', 'ignore')
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.payerMemberId} IS NULL
          AND ${table.receivedByMemberId} IS NULL
        )
      )`,
    ),
    splitForSettlementCheck: check(
      "expense_events_split_for_settlement_check",
      sql`${table.splitForSettlement} = false OR ${table.classificationType} = 'shared'`,
    ),
  }),
);

export const expenseAllocations = pgTable(
  "expense_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    expenseEventId: uuid("expense_event_id")
      .notNull()
      .references(() => expenseEvents.id),
    reportMonth: date("report_month").notNull(),
    allocatedAmount: numeric("allocated_amount", { precision: 18, scale: 6 }).notNull(),
    allocationMethod: allocationMethodEnum("allocation_method").notNull(),
    coverageStartDate: date("coverage_start_date"),
    coverageEndDate: date("coverage_end_date"),
    ...timestamps,
  },
  (table) => ({
    expenseEventIdx: index("expense_allocations_event_idx").on(table.expenseEventId),
    reportMonthIdx: index("expense_allocations_report_month_idx").on(table.reportMonth),
  }),
);

export const manualRecurringExpenses = pgTable(
  "manual_recurring_expenses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    title: text("title").notNull(),
    eventKind: eventKindEnum("event_kind").notNull(),
    payerMemberId: uuid("payer_member_id").references(() => workspaceMembers.id),
    personalOwnerMemberId: uuid("personal_owner_member_id").references(() => workspaceMembers.id),
    receivedByMemberId: uuid("received_by_member_id").references(() => workspaceMembers.id),
    classificationType: classificationTypeEnum("classification_type").notNull(),
    splitForSettlement: boolean("split_for_settlement").notNull().default(false),
    category: text("category"),
    categoryId: uuid("category_id").references(() => workspaceCategories.id, {
      onDelete: "set null",
    }),
    active: boolean("active").notNull().default(true),
    amountVaries: boolean("amount_varies").notNull().default(false),
    ...timestamps,
  },
  (table) => ({
    memberAttributionCheck: check(
      "manual_recurring_expenses_member_attribution_check",
      sql`(
        (
          ${table.classificationType} = 'personal'
          AND ${table.personalOwnerMemberId} IS NOT NULL
          AND ${table.receivedByMemberId} IS NULL
        )
        OR (
          ${table.classificationType} = 'shared'
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.receivedByMemberId} IS NULL
        )
        OR (
          ${table.classificationType} = 'income'
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.payerMemberId} IS NULL
        )
        OR (
          ${table.classificationType} IN ('transfer', 'ignore')
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.payerMemberId} IS NULL
          AND ${table.receivedByMemberId} IS NULL
        )
      )`,
    ),
    splitForSettlementCheck: check(
      "manual_recurring_expenses_split_for_settlement_check",
      sql`${table.splitForSettlement} = false OR ${table.classificationType} = 'shared'`,
    ),
  }),
);

export const recurringEntryVersions = pgTable(
  "recurring_entry_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recurringEntryId: uuid("recurring_entry_id")
      .notNull()
      .references(() => manualRecurringExpenses.id),
    effectiveStartMonth: date("effective_start_month").notNull(),
    effectiveEndMonth: date("effective_end_month"),
    amount: numeric("amount", { precision: 18, scale: 6 }).notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    normalizationMode: normalizationModeEnum("normalization_mode").notNull(),
    recurrenceRule: text("recurrence_rule").notNull(),
    notes: text("notes"),
    ...timestamps,
  },
  (table) => ({
    recurringEntryStartMonthIdx: index("recurring_entry_versions_entry_month_idx").on(
      table.recurringEntryId,
      table.effectiveStartMonth,
    ),
  }),
);

export const manualEntries = pgTable(
  "manual_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    sourceType: manualEntrySourceTypeEnum("source_type").notNull(),
    sourceId: uuid("source_id"),
    eventKind: eventKindEnum("event_kind").notNull(),
    title: text("title").notNull(),
    originalCurrency: char("original_currency", { length: 3 }).notNull(),
    originalAmount: numeric("original_amount", { precision: 18, scale: 6 }).notNull(),
    workspaceCurrency: char("workspace_currency", { length: 3 }).notNull(),
    normalizedAmount: numeric("normalized_amount", { precision: 18, scale: 6 }).notNull(),
    normalizationRate: numeric("normalization_rate", { precision: 18, scale: 8 }),
    ...valuationColumns(),
    normalizationRateSource: text("normalization_rate_source"),
    payerMemberId: uuid("payer_member_id").references(() => workspaceMembers.id),
    personalOwnerMemberId: uuid("personal_owner_member_id").references(() => workspaceMembers.id),
    receivedByMemberId: uuid("received_by_member_id").references(() => workspaceMembers.id),
    classificationType: classificationTypeEnum("classification_type").notNull(),
    splitForSettlement: boolean("split_for_settlement").notNull().default(false),
    category: text("category"),
    categoryId: uuid("category_id").references(() => workspaceCategories.id, {
      onDelete: "set null",
    }),
    eventDate: date("event_date").notNull(),
    ...timestamps,
  },
  (table) => ({
    pendingFxIdx: index("manual_entries_pending_fx_idx")
      .on(table.workspaceId, table.referenceMonth, table.id)
      .where(sql`${table.valuationState} = 'pending'`),
    workspaceEventDateIdx: index("manual_entries_workspace_event_date_idx").on(
      table.workspaceId,
      table.eventDate,
    ),
    sourceIdx: index("manual_entries_source_idx").on(table.sourceType, table.sourceId),
    memberAttributionCheck: check(
      "manual_entries_member_attribution_check",
      sql`(
        (
          ${table.classificationType} = 'personal'
          AND ${table.personalOwnerMemberId} IS NOT NULL
          AND ${table.receivedByMemberId} IS NULL
        )
        OR (
          ${table.classificationType} = 'shared'
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.receivedByMemberId} IS NULL
        )
        OR (
          ${table.classificationType} = 'income'
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.payerMemberId} IS NULL
        )
        OR (
          ${table.classificationType} IN ('transfer', 'ignore')
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.payerMemberId} IS NULL
          AND ${table.receivedByMemberId} IS NULL
        )
      )`,
    ),
    splitForSettlementCheck: check(
      "manual_entries_split_for_settlement_check",
      sql`${table.splitForSettlement} = false OR ${table.classificationType} = 'shared'`,
    ),
  }),
);

export const manualEntryOverrides = pgTable(
  "manual_entry_overrides",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    manualEntryId: uuid("manual_entry_id")
      .notNull()
      .references(() => manualEntries.id),
    overrideType: manualEntryOverrideTypeEnum("override_type").notNull(),
    oldValueJson: jsonb("old_value_json"),
    newValueJson: jsonb("new_value_json").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    manualEntryOverrideUnique: unique().on(table.manualEntryId, table.overrideType),
  }),
);

export const sharedExpenseSplits = pgTable(
  "shared_expense_splits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    expenseEventId: uuid("expense_event_id")
      .notNull()
      .references(() => expenseEvents.id),
    splitMode: splitModeEnum("split_mode").notNull(),
    splitDefinitionJson: jsonb("split_definition_json").notNull(),
    settlementStatus: settlementStatusEnum("settlement_status").notNull(),
    ...timestamps,
  },
  (table) => ({
    expenseEventUnique: unique().on(table.expenseEventId),
    expenseEventIdx: index("shared_expense_splits_event_idx").on(table.expenseEventId),
  }),
);
