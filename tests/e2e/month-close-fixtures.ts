import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";

export const DEV_USER_EMAIL = "dev@finapp.local";

export function closeRegion(page: Page) {
  return page.getByRole("region", { name: /^Monthly close for / });
}

export function closeStep(page: Page, label: string) {
  return closeRegion(page).locator("[data-step-id]").filter({ hasText: label });
}

export function statementLine(page: Page, cardName: string) {
  return closeRegion(page).getByRole("list", { name: /^Statements for / }).getByRole("listitem").filter({ hasText: cardName });
}

export function recurringLine(page: Page, title: string) {
  return closeRegion(page).getByRole("list", { name: /^Recurring entries for / }).getByRole("listitem").filter({ hasText: title });
}

export function utcMonthFromNow(offset: number) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString().slice(0, 7);
}

export function monthLabel(month: string) {
  return new Date(`${month}-01T00:00:00Z`).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export async function expectStepStates(page: Page, states: [string, string, string]) {
  const steps = closeRegion(page).locator("[data-step-id]");
  await expect(steps).toHaveCount(3);
  for (const [index, state] of states.entries()) {
    await expect(steps.nth(index)).toHaveAttribute("data-step-state", state);
  }
}

export async function runTeardown(steps: Array<() => Promise<unknown>>, { bodyPassed }: { bodyPassed: boolean }) {
  const failureMessages: string[] = [];
  for (const step of steps) {
    try {
      await step();
    } catch (error) {
      failureMessages.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (failureMessages.length === 0) return;
  const summary = `${failureMessages.length} teardown step(s) failed:\n${failureMessages.join("\n")}`;
  // Throwing here while the body already failed would replace the body's error in the report.
  if (!bodyPassed) {
    console.error(summary);
    return;
  }
  throw new Error(summary);
}

export type TestDatabase = Awaited<ReturnType<typeof connectTestDatabase>>;

export async function connectTestDatabase() {
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  return db;
}

type CardFixture = { name: string; ownerIndex?: number; transactionMonths: string[] };

/** Creates a workspace that becomes the dev user's current one; member 0 is the dev user. */
export async function createCardWorkspace(
  db: TestDatabase,
  { name, extraMemberNames = [], cards }: { name: string; extraMemberNames?: string[]; cards: CardFixture[] },
) {
  const { rows: [workspace] } = await db.query("insert into workspaces (name, base_currency) values ($1, 'ILS') returning id", [name]);
  const workspaceId = workspace.id as string;
  const { rows: [devMember] } = await db.query(
    "insert into workspace_members (workspace_id, user_id, role) select $1, id, 'owner' from users where email = $2 returning id, user_id",
    [workspaceId, DEV_USER_EMAIL],
  );
  const memberIds: string[] = [devMember.id];
  const extraUserIds: string[] = [];
  for (const memberName of extraMemberNames) {
    const { rows: [user] } = await db.query("insert into users (email, display_name) values ($1, $2) returning id", [`${randomUUID()}@example.test`, memberName]);
    const { rows: [member] } = await db.query("insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'member') returning id", [workspaceId, user.id]);
    extraUserIds.push(user.id);
    memberIds.push(member.id);
  }
  const { rows: [batch] } = await db.query(
    "insert into imports (workspace_id, uploaded_by_user_id, type, file_kind, original_filename, storage_path, file_checksum, import_status) values ($1, $2, 'bank', 'csv', 'cards.csv', 'test', $3, 'completed') returning id",
    [workspaceId, devMember.user_id, randomUUID()],
  );
  const cardIds: Record<string, string> = {};
  for (const card of cards) {
    const { rows: [account] } = await db.query(
      "insert into financial_accounts (workspace_id, account_type, display_name, owner_member_id) values ($1, 'credit_card', $2, $3) returning id",
      [workspaceId, card.name, memberIds[card.ownerIndex ?? 0]],
    );
    cardIds[card.name] = account.id;
    for (const month of card.transactionMonths) {
      const { rows: [transaction] } = await db.query(
        "insert into transactions (workspace_id, account_id, import_id, transaction_date, description, original_currency, original_amount, workspace_currency, normalized_amount, direction, dedupe_hash) values ($1, $2, $3, $4, 'Card payment', 'ILS', 40, 'ILS', 40, 'debit', $5) returning id",
        [workspaceId, account.id, batch.id, `${month}-10`, randomUUID()],
      );
      await db.query(
        "insert into transaction_classifications (transaction_id, classification_type, decided_by, reviewed_at) values ($1, 'transfer', 'user', now())",
        [transaction.id],
      );
    }
  }

  async function cleanup() {
    await db.query("delete from month_close_skips where workspace_id = $1", [workspaceId]);
    await db.query("delete from transaction_classifications where transaction_id in (select id from transactions where workspace_id = $1)", [workspaceId]);
    await db.query("delete from transactions where workspace_id = $1", [workspaceId]);
    await db.query("delete from financial_accounts where workspace_id = $1", [workspaceId]);
    await db.query("delete from imports where workspace_id = $1", [workspaceId]);
    await db.query("delete from workspace_members where workspace_id = $1", [workspaceId]);
    await db.query("delete from workspaces where id = $1", [workspaceId]);
    if (extraUserIds.length > 0) await db.query("delete from users where id = any($1::uuid[])", [extraUserIds]);
  }

  return { workspaceId, cardIds, cleanup };
}
