import { sql } from "drizzle-orm";
import { check, date, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { users, workspaces } from "./core";

export const MONTH_CLOSE_SKIP_SUBJECT_TYPES = ["account", "recurring_rule"] as const;
export type MonthCloseSkipSubjectType = (typeof MONTH_CLOSE_SKIP_SUBJECT_TYPES)[number];

export const monthCloseSkips = pgTable(
  "month_close_skips",
  {
    workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id),
    month: date("month").notNull(),
    subjectType: text("subject_type").$type<MonthCloseSkipSubjectType>().notNull(),
    subjectId: uuid("subject_id").notNull(),
    skippedByUserId: uuid("skipped_by_user_id").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.month, table.subjectType, table.subjectId] }),
    check("month_close_skips_month_check", sql`extract(day from ${table.month}) = 1`),
    check("month_close_skips_subject_type_check", sql`${table.subjectType} in ('account', 'recurring_rule')`),
  ],
);
