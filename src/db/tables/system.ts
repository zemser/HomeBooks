import {
  boolean,
  char,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { timestamps } from "./columns";
import { periodTypeEnum, workspaces } from "./core";

export const fxRateRequests = pgTable("fx_rate_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  baseCurrency: char("base_currency", { length: 3 }).notNull(),
  quoteCurrency: char("quote_currency", { length: 3 }).notNull(),
  yearMonth: date("year_month").notNull(),
  phase: text("phase").notNull().default("fetch"),
  attempts: integer("attempts").notNull().default(0),
  availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
  lease: uuid("lease"),
  requestedDuringRepair: boolean("requested_during_repair").notNull().default(false),
  lastError: text("last_error"),
  failedAt: timestamp("failed_at", { withTimezone: true }),
}, table => ({
  pairMonthUnique: unique().on(table.baseCurrency, table.quoteCurrency, table.yearMonth),
  availableIdx: index("fx_rate_requests_available_idx").on(table.availableAt),
}));

export const periodSummaries = pgTable(
  "period_summaries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    periodType: periodTypeEnum("period_type").notNull(),
    periodStart: date("period_start").notNull(),
    periodEnd: date("period_end").notNull(),
    summaryType: text("summary_type").notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
    summaryJson: jsonb("summary_json").notNull(),
  },
  (table) => ({
    periodLookupIdx: index("period_summaries_lookup_idx").on(
      table.workspaceId,
      table.periodType,
      table.periodStart,
      table.periodEnd,
      table.summaryType,
    ),
  }),
);

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    jobType: text("job_type").notNull(),
    jobPayload: jsonb("job_payload").notNull(),
    status: text("status").notNull(),
    attemptCount: integer("attempt_count").notNull().default(0),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    lastError: text("last_error"),
    ...timestamps,
  },
  (table) => ({
    statusAvailableIdx: index("jobs_status_available_idx").on(table.status, table.availableAt),
  }),
);

export const fxHistoryAudit = pgTable("fx_history_audit", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
  runId: uuid("run_id").notNull(),
  sourceKind: text("source_kind").notNull(),
  sourceId: uuid("source_id").notNull(),
  reason: text("reason").notNull(),
  effectiveDate: date("effective_date").notNull(),
  beforeValue: jsonb("before_value").notNull(),
  afterValue: jsonb("after_value").notNull(),
  afterVersion: text("after_version").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  runSource: unique().on(table.workspaceId, table.runId, table.sourceKind, table.sourceId),
}));
