import {
  char,
  date,
  index,
  numeric,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { timestamps } from "./columns";
import { investmentActivityTypeEnum, assetTypeEnum, workspaces, workspaceMembers } from "./core";
import { importSources, imports } from "./ledger";

export const investmentAccounts = pgTable(
  "investment_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    ownerMemberId: uuid("owner_member_id").references(() => workspaceMembers.id),
    displayName: text("display_name").notNull(),
    canonicalDisplayName: text("canonical_display_name").notNull(),
    importSourceId: uuid("import_source_id").references(() => importSources.id),
    accountCurrency: char("account_currency", { length: 3 }),
    ...timestamps,
  },
  (table) => ({
    workspaceOwnerSourceCanonicalUnique: unique(
      "investment_accounts_workspace_owner_source_canonical_unique",
    ).on(
      table.workspaceId,
      table.ownerMemberId,
      table.importSourceId,
      table.canonicalDisplayName,
    ),
  }),
);

export const investmentActivities = pgTable("investment_activities", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id")
    .notNull()
    .references(() => workspaces.id),
  investmentAccountId: uuid("investment_account_id")
    .notNull()
    .references(() => investmentAccounts.id),
  importId: uuid("import_id")
    .notNull()
    .references(() => imports.id),
  activityDate: date("activity_date").notNull(),
  assetSymbol: text("asset_symbol"),
  assetName: text("asset_name").notNull(),
  activityType: investmentActivityTypeEnum("activity_type").notNull(),
  quantity: numeric("quantity", { precision: 18, scale: 8 }),
  unitPrice: numeric("unit_price", { precision: 18, scale: 8 }),
  totalAmount: numeric("total_amount", { precision: 18, scale: 6 }),
  currency: char("currency", { length: 3 }),
  normalizedAmount: numeric("normalized_amount", { precision: 18, scale: 6 }),
  ...timestamps,
});

export const holdingSnapshots = pgTable(
  "holding_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    importId: uuid("import_id")
      .notNull()
      .references(() => imports.id),
    investmentAccountId: uuid("investment_account_id")
      .notNull()
      .references(() => investmentAccounts.id),
    snapshotDate: date("snapshot_date").notNull(),
    assetName: text("asset_name").notNull(),
    assetSymbol: text("asset_symbol"),
    assetType: assetTypeEnum("asset_type").notNull(),
    quantity: numeric("quantity", { precision: 18, scale: 8 }),
    marketValue: numeric("market_value", { precision: 18, scale: 6 }).notNull(),
    marketValueCurrency: char("market_value_currency", { length: 3 }).notNull(),
    normalizedMarketValue: numeric("normalized_market_value", {
      precision: 18,
      scale: 6,
    }).notNull(),
    costBasis: numeric("cost_basis", { precision: 18, scale: 6 }),
    gainLoss: numeric("gain_loss", { precision: 18, scale: 6 }),
    ...timestamps,
  },
  (table) => ({
    workspaceSnapshotDateIdx: index("holding_snapshots_workspace_date_idx").on(
      table.workspaceId,
      table.snapshotDate,
    ),
    importIdx: index("holding_snapshots_import_idx").on(table.importId),
    accountSnapshotDateIdx: index("holding_snapshots_account_date_idx").on(
      table.investmentAccountId,
      table.snapshotDate,
    ),
  }),
);
