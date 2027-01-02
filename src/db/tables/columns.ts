import {
  type AnyPgColumn,
  char,
  date,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export type ValuationPolicy = "legacy" | "previous-month-v1";
export type ValuationState = "legacy" | "recorded" | "converted" | "pending";

export function valuationColumns() {
  return {
    valuationState: text("valuation_state").$type<ValuationState>().notNull().default("legacy"),
    valuationPolicy: text("valuation_policy").$type<ValuationPolicy>().notNull().default("legacy"),
    referenceMonth: date("reference_month"),
    exchangeRateId: uuid("exchange_rate_id").references((): AnyPgColumn => exchangeRateMonthly.id),
  };
}

export const exchangeRateMonthly = pgTable(
  "exchange_rate_monthly",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    baseCurrency: char("base_currency", { length: 3 }).notNull(),
    quoteCurrency: char("quote_currency", { length: 3 }).notNull(),
    yearMonth: date("year_month").notNull(),
    averageRate: numeric("average_rate", { precision: 18, scale: 8 }).notNull(),
    sourceName: text("source_name").notNull(),
    provider: text("provider"),
    seriesCode: text("series_code"),
    calculationVersion: text("calculation_version"),
    observationCount: integer("observation_count"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    pairMonthSourceUnique: unique().on(
      table.baseCurrency,
      table.quoteCurrency,
      table.yearMonth,
      table.sourceName,
    ),
  }),
);
