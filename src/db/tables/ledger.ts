import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  char,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { timestamps, valuationColumns } from "./columns";
import { importTypeEnum, fileKindEnum, importStatusEnum, classificationTypeEnum, ruleMatchTypeEnum, decisionSourceEnum, users, workspaces, workspaceMembers, workspaceCategories } from "./core";

export const importSources = pgTable("import_sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  type: importTypeEnum("type").notNull(),
  name: text("name").notNull(),
  countryCode: char("country_code", { length: 2 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  typeNameUnique: unique().on(table.type, table.name),
}));

export const importTemplates = pgTable("import_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  importSourceId: uuid("import_source_id")
    .notNull()
    .references(() => importSources.id),
  templateName: text("template_name").notNull(),
  fileKind: fileKindEnum("file_kind").notNull(),
  sheetNamePattern: text("sheet_name_pattern"),
  headerMappingJson: jsonb("header_mapping_json").notNull(),
  dateFormat: text("date_format"),
  amountRulesJson: jsonb("amount_rules_json"),
  sectionRulesJson: jsonb("section_rules_json"),
  active: boolean("active").notNull().default(true),
  ...timestamps,
}, (table) => ({
  sourceTemplateUnique: unique().on(table.importSourceId, table.templateName),
}));

export const imports = pgTable(
  "imports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    uploadedByUserId: uuid("uploaded_by_user_id")
      .notNull()
      .references(() => users.id),
    importSourceId: uuid("import_source_id").references(() => importSources.id),
    importTemplateId: uuid("import_template_id").references(() => importTemplates.id),
    type: importTypeEnum("type").notNull(),
    fileKind: fileKindEnum("file_kind").notNull(),
    originalFilename: text("original_filename").notNull(),
    storagePath: text("storage_path").notNull(),
    fileChecksum: text("file_checksum").notNull(),
    importStatus: importStatusEnum("import_status").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    errorSummary: text("error_summary"),
    ...timestamps,
  },
  (table) => ({
    workspaceTypeCreatedIdx: index("imports_workspace_type_created_idx").on(
      table.workspaceId,
      table.type,
      table.createdAt,
    ),
    workspaceChecksumTypeUnique: unique().on(table.workspaceId, table.fileChecksum, table.type),
  }),
);

export const importRows = pgTable(
  "import_rows",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    importId: uuid("import_id")
      .notNull()
      .references(() => imports.id),
    rowIndex: integer("row_index").notNull(),
    sheetName: text("sheet_name"),
    sectionName: text("section_name"),
    rawDataJson: jsonb("raw_data_json").notNull(),
    parseStatus: text("parse_status").notNull(),
    parseError: text("parse_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    importRowIdx: index("import_rows_import_row_idx").on(table.importId, table.rowIndex),
  }),
);

export const financialAccounts = pgTable("financial_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id),
  ownerMemberId: uuid("owner_member_id").references(() => workspaceMembers.id),
  accountType: text("account_type").notNull(),
  displayName: text("display_name").notNull(),
  importSourceId: uuid("import_source_id").references(() => importSources.id),
  externalAccountLabel: text("external_account_label"),
  expectedUntilMonth: date("expected_until_month"),
  ...timestamps,
}, (table) => ({
  expectedUntilMonthCheck: check(
    "financial_accounts_expected_until_month_check",
    sql`extract(day from ${table.expectedUntilMonth}) = 1`,
  ),
}));

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    accountId: uuid("account_id")
      .notNull()
      .references(() => financialAccounts.id),
    importId: uuid("import_id")
      .notNull()
      .references(() => imports.id),
    transactionDate: date("transaction_date").notNull(),
    bookingDate: date("booking_date"),
    statementSection: text("statement_section"),
    description: text("description").notNull(),
    merchantRaw: text("merchant_raw"),
    originalCurrency: char("original_currency", { length: 3 }),
    originalAmount: numeric("original_amount", { precision: 18, scale: 6 }).notNull(),
    settlementCurrency: char("settlement_currency", { length: 3 }),
    settlementAmount: numeric("settlement_amount", { precision: 18, scale: 6 }),
    workspaceCurrency: char("workspace_currency", { length: 3 }).notNull(),
    normalizedAmount: numeric("normalized_amount", { precision: 18, scale: 6 }).notNull(),
    normalizationRate: numeric("normalization_rate", { precision: 18, scale: 8 }),
    ...valuationColumns(),
    normalizationRateSource: text("normalization_rate_source"),
    direction: text("direction").notNull(),
    externalReference: text("external_reference"),
    refundOfTransactionId: uuid("refund_of_transaction_id").references((): AnyPgColumn => transactions.id),
    dedupeHash: text("dedupe_hash").notNull(),
    ...timestamps,
  },
  (table) => ({
    pendingFxIdx: index("transactions_pending_fx_idx")
      .on(table.workspaceId, table.referenceMonth, table.id)
      .where(sql`${table.valuationState} = 'pending'`),
    workspaceTransactionDateIdx: index("transactions_workspace_date_idx").on(
      table.workspaceId,
      table.transactionDate,
    ),
    refundPurchaseIdx: index("transactions_refund_purchase_idx").on(table.refundOfTransactionId).where(sql`${table.refundOfTransactionId} is not null`),
    workspaceDedupeIdx: index("transactions_workspace_dedupe_idx").on(
      table.workspaceId,
      table.dedupeHash,
    ),
    importIdx: index("transactions_import_idx").on(table.importId),
  }),
);

export const transactionClassifications = pgTable(
  "transaction_classifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id),
    classificationType: classificationTypeEnum("classification_type").notNull(),
    memberOwnerId: uuid("member_owner_id").references(() => workspaceMembers.id),
    personalOwnerMemberId: uuid("personal_owner_member_id").references(() => workspaceMembers.id),
    paidByMemberId: uuid("paid_by_member_id").references(() => workspaceMembers.id),
    receivedByMemberId: uuid("received_by_member_id").references(() => workspaceMembers.id),
    splitForSettlement: boolean("split_for_settlement").notNull().default(false),
    category: text("category"),
    categoryId: uuid("category_id").references(() => workspaceCategories.id, {
      onDelete: "set null",
    }),
    confidence: numeric("confidence", { precision: 5, scale: 4 }),
    decidedBy: decisionSourceEnum("decided_by").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    decisionBatchId: uuid("decision_batch_id"),
    ...timestamps,
  },
  (table) => ({
    transactionUnique: unique().on(table.transactionId),
    memberAttributionCheck: check(
      "transaction_classifications_member_attribution_check",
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
          AND ${table.paidByMemberId} IS NULL
        )
        OR (
          ${table.classificationType} IN ('transfer', 'ignore')
          AND ${table.personalOwnerMemberId} IS NULL
          AND ${table.paidByMemberId} IS NULL
          AND ${table.receivedByMemberId} IS NULL
        )
      )`,
    ),
    splitForSettlementCheck: check(
      "transaction_classifications_split_for_settlement_check",
      sql`${table.splitForSettlement} = false OR ${table.classificationType} = 'shared'`,
    ),
  }),
);

export const classificationDecisionBatches = pgTable(
  "classification_decision_batches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    actionType: text("action_type").notNull(),
    transactionIds: jsonb("transaction_ids").$type<string[]>().notNull(),
    previousClassifications: jsonb("previous_classifications")
      .$type<Array<{
        transactionId: string;
        classification: {
          id: string;
          transactionId: string;
          classificationType: string;
          memberOwnerId: string | null;
          personalOwnerMemberId: string | null;
          paidByMemberId: string | null;
          receivedByMemberId: string | null;
          splitForSettlement?: boolean | null;
          category: string | null;
          categoryId: string | null;
          confidence: string | null;
          decidedBy: "rule" | "user" | "system_default";
          reviewedAt: string | null;
          decisionBatchId: string | null;
          createdAt: string;
          updatedAt: string;
        } | null;
        allocation?: {
          reportingMode: "payment_date" | "allocated_period";
          rows: Array<{
            allocationMethod: "single_month" | "equal_split" | "manual_split";
            coverageStartDate: string | null;
            coverageEndDate: string | null;
            reportMonth: string;
            allocatedAmount: string;
          }>;
        } | null;
      }>>()
      .notNull(),
    previousRules: jsonb("previous_rules")
      .$type<Array<{
        id: string;
        matchType: "contains" | "regex" | "exact";
        matchValue: string;
        defaultClassificationType: string;
        defaultMemberOwnerId: string | null;
        defaultPersonalOwnerMemberId: string | null;
        defaultPaidByMemberId: string | null;
        defaultReceivedByMemberId: string | null;
        defaultSplitForSettlement?: boolean | null;
        defaultCategory: string | null;
        defaultCategoryId: string | null;
        priority: number;
        active: boolean;
        createdAt: string;
        updatedAt: string;
      }> | null>()
      .default(null),
    previousSplits: jsonb("previous_splits")
      .$type<Array<{
        expenseEventId: string;
        sourceType: "transaction" | "manual" | "recurring";
        sourceId: string;
        splitMode: "equal" | "percentage" | "fixed";
        splitDefinitionJson: unknown;
        settlementStatus: "open" | "settled" | "ignored";
      }> | null>()
      .default(null),
    ruleMatchValue: text("rule_match_value"),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => ({
    workspaceCreatedIdx: index("classification_decision_batches_workspace_created_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
  }),
);

export const classificationRules = pgTable(
  "classification_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    matchType: ruleMatchTypeEnum("match_type").notNull(),
    matchValue: text("match_value").notNull(),
    defaultClassificationType: classificationTypeEnum("default_classification_type").notNull(),
    defaultMemberOwnerId: uuid("default_member_owner_id").references(() => workspaceMembers.id),
    defaultPersonalOwnerMemberId: uuid("default_personal_owner_member_id").references(
      () => workspaceMembers.id,
    ),
    defaultPaidByMemberId: uuid("default_paid_by_member_id").references(() => workspaceMembers.id),
    defaultReceivedByMemberId: uuid("default_received_by_member_id").references(
      () => workspaceMembers.id,
    ),
    defaultSplitForSettlement: boolean("default_split_for_settlement").notNull().default(false),
    defaultCategory: text("default_category"),
    defaultCategoryId: uuid("default_category_id").references(() => workspaceCategories.id, {
      onDelete: "set null",
    }),
    priority: integer("priority").notNull().default(100),
    active: boolean("active").notNull().default(true),
    ...timestamps,
  },
  (table) => ({
    workspacePriorityIdx: index("classification_rules_workspace_priority_idx").on(
      table.workspaceId,
      table.active,
      table.priority,
    ),
    memberAttributionCheck: check(
      "classification_rules_member_attribution_check",
      sql`(
        (
          ${table.defaultClassificationType} = 'personal'
          AND ${table.defaultReceivedByMemberId} IS NULL
        )
        OR (
          ${table.defaultClassificationType} = 'shared'
          AND ${table.defaultPersonalOwnerMemberId} IS NULL
          AND ${table.defaultReceivedByMemberId} IS NULL
        )
        OR (
          ${table.defaultClassificationType} = 'income'
          AND ${table.defaultPersonalOwnerMemberId} IS NULL
          AND ${table.defaultPaidByMemberId} IS NULL
        )
        OR (
          ${table.defaultClassificationType} IN ('transfer', 'ignore')
          AND ${table.defaultPersonalOwnerMemberId} IS NULL
          AND ${table.defaultPaidByMemberId} IS NULL
          AND ${table.defaultReceivedByMemberId} IS NULL
        )
      )`,
    ),
    splitForSettlementCheck: check(
      "classification_rules_default_split_for_settlement_check",
      sql`${table.defaultSplitForSettlement} = false OR ${table.defaultClassificationType} = 'shared'`,
    ),
  }),
);
