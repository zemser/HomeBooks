import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

import {
  closeRegion,
  closeStep,
  connectTestDatabase,
  createCardWorkspace,
  DEV_USER_EMAIL,
  expectStepStates,
  monthLabel,
  recurringLine,
  runTeardown,
  statementLine,
  utcMonthFromNow,
  type TestDatabase,
} from "./month-close-fixtures";
import { loadReviewData } from "./review-test-helpers";

async function insertMonthlyRule(
  db: TestDatabase,
  workspaceId: string,
  title: string,
  startMonth: string,
  amountVaries = false,
) {
  // Inserted directly so no rows are generated, as when a new month starts before anyone opens /recurring.
  const { rows: [rule] } = await db.query(
    "insert into manual_recurring_expenses (workspace_id, title, event_kind, classification_type, amount_varies) values ($1, $2, 'expense', 'shared', $3) returning id",
    [workspaceId, title, amountVaries],
  );
  await db.query(
    "insert into recurring_entry_versions (recurring_entry_id, effective_start_month, amount, currency, normalization_mode, recurrence_rule) values ($1, $2, 100, 'ILS', 'none', 'monthly')",
    [rule.id, `${startMonth}-01`],
  );
  return rule.id as string;
}

test("the seeded month walks from review to recurring once every row is classified", async ({ page, request }) => {
  test.skip(!process.env.TEST_DATABASE_URL, "Requires the local test database to add a recurring rule.");
  await page.setViewportSize({ width: 1280, height: 900 });
  let db: TestDatabase | null = null;
  let ruleId: string | null = null;
  const ruleTitle = `ביטוח ${randomUUID().slice(0, 8)}`;
  const undoBatchIds: string[] = [];
  let bodyPassed = false;

  try {
    db = await connectTestDatabase();
    const reviewData = await loadReviewData(page);
    const devMember = reviewData.members.find((member) => member.displayName === "Dev User");
    const category = reviewData.categoryCatalog[0];
    expect(reviewData.queue.length, "the seed leaves rows to review").toBeGreaterThan(0);
    expect(devMember && category).toBeTruthy();
    const classifyShared = async (transactionIds: string[]) => {
      const classified = await request.post("/api/transaction-classifications/bulk", {
        data: { transactionIds, classificationType: "shared", categoryId: category.id, paidByMemberId: devMember!.id },
      });
      expect(classified.ok(), await classified.text()).toBeTruthy();
      undoBatchIds.push(((await classified.json()) as { undoBatchId: string }).undoBatchId);
    };

    await page.goto("/");
    const cta = closeRegion(page).getByRole("link", { name: /^Review \d+ transactions?$/ });
    await expect(cta).toBeVisible();
    const month = new URL(await cta.getAttribute("href") ?? "", "http://x").searchParams.get("month");
    expect(month).toMatch(/^\d{4}-\d{2}$/);
    await expect(cta).toHaveAttribute("href", `/transactions/review?month=${month}`);
    await expectStepStates(page, ["done", "current", "upcoming"]);
    await expect(closeRegion(page).getByText("Step 2 of 3: Review & classify.")).toBeVisible();
    await expect(closeStep(page, "Review & classify")).toContainText("Next");
    await expect(closeRegion(page).getByRole("link")).toHaveCount(3);

    const { rows: [membership] } = await db.query(
      "select wm.workspace_id from workspace_members wm join users u on u.id = wm.user_id where u.email = $1 and wm.is_active order by wm.created_at desc limit 1",
      [DEV_USER_EMAIL],
    );
    ruleId = await insertMonthlyRule(db, membership.workspace_id, ruleTitle, month!);

    await classifyShared(reviewData.queue.map((row) => row.id));
    const { rows: unresolvedRows } = await db.query(
      "select c.transaction_id from transaction_classifications c join transactions t on t.id = c.transaction_id where t.workspace_id = $1 and ((c.classification_type in ('personal', 'shared') and c.paid_by_member_id is null) or (c.classification_type = 'income' and c.received_by_member_id is null))",
      [membership.workspace_id],
    );
    if (unresolvedRows.length > 0) {
      await page.reload();
      await expectStepStates(page, ["done", "current", "upcoming"]);
      await expect(closeRegion(page).getByRole("link", { name: /^Confirm people on \d+ transactions?$/ }))
        .toHaveAttribute("href", `/transactions/all?month=${month}`);
      await classifyShared(unresolvedRows.map((row) => row.transaction_id as string));
    }

    await page.reload();
    await expectStepStates(page, ["done", "done", "current"]);
    await expect(closeRegion(page).getByRole("status")).toHaveText(`${monthLabel(month!)}: 1 recurring entry waiting.`);
    await expect(closeStep(page, "Confirm recurring")).toContainText("1 recurring rule is not added");
    await expect(recurringLine(page, ruleTitle)).toHaveAttribute("data-line-status", "waiting");
    await expect(closeRegion(page).getByRole("link", { name: "Open recurring" })).toHaveAttribute("href", "/recurring");
    await expect(closeStep(page, "Review & classify").getByRole("link", { name: "View transactions" }))
      .toHaveAttribute("href", `/transactions/all?month=${month}`);
    await expect(page.getByRole("main").getByRole("link", { name: /^Review \d+ transactions?$/ })).toHaveCount(0);
    bodyPassed = true;
  } finally {
    await runTeardown([
      ...undoBatchIds.reverse().map((batchId) => async () => {
        const undone = await request.post("/api/transaction-classifications/undo", { data: { batchId } });
        expect(undone.ok(), `undo ${batchId}`).toBeTruthy();
      }),
      async () => {
        if (!ruleId) return;
        expect((await request.delete(`/api/recurring/${ruleId}`)).ok(), "delete recurring rule").toBeTruthy();
      },
      async () => {
        await db?.end();
      },
    ], { bodyPassed });
  }
});

test("a solo workspace walks an empty, manual-only, and recurring-missing month to Month ready", async ({ page, request }) => {
  test.skip(!process.env.TEST_DATABASE_URL, "Requires the local test database to create the solo workspace.");
  await page.setViewportSize({ width: 1280, height: 900 });
  const db = await connectTestDatabase();
  const suffix = randomUUID().slice(0, 8);
  const month = utcMonthFromNow(0);
  let workspaceId: string | null = null;
  let manualEntryId: string | null = null;
  let ruleId: string | null = null;
  let bodyPassed = false;

  try {
    const { rows: [workspace] } = await db.query(
      "insert into workspaces (name, base_currency) values ($1, 'ILS') returning id",
      [`Monthly close ${suffix}`],
    );
    workspaceId = workspace.id;
    await db.query(
      "insert into workspace_members (workspace_id, user_id, role) select $1, id, 'owner' from users where email = $2",
      [workspaceId, DEV_USER_EMAIL],
    );

    await page.goto(`/?month=${month}`);
    await expect(page.getByText(`Monthly close ${suffix}`).first()).toBeVisible();
    await expectStepStates(page, ["current", "upcoming", "upcoming"]);
    await expect(closeRegion(page).getByRole("link", { name: "Import transactions" })).toHaveAttribute("href", "/transactions");
    await expect(closeStep(page, "Import statements")).toContainText("No imported or manual activity yet.");

    const created = await request.post("/api/manual-entries", { data: {
      title: `קפה ${suffix}`, eventKind: "expense", classificationType: "shared", amount: 12, eventDate: `${month}-02`,
    } });
    expect(created.ok(), await created.text()).toBeTruthy();
    manualEntryId = ((await created.json()) as { manualEntryId: string }).manualEntryId;

    await page.reload();
    await expect(closeRegion(page)).toContainText("Month ready");
    await expect(closeRegion(page).getByRole("link", { name: "View monthly report" }))
      .toHaveAttribute("href", `/reports?month=${month}&mode=payment_date`);
    await expect(closeRegion(page).getByRole("button", { name: "Show steps" })).toHaveAttribute("aria-expanded", "false");
    await expect(closeRegion(page).getByRole("list", { name: /^Monthly close steps for / })).toBeHidden();

    ruleId = await insertMonthlyRule(db, workspaceId!, `שכר דירה ${suffix}`, month);
    await page.reload();
    await expect(closeRegion(page).getByText(`${monthLabel(month)} · Recurring not added`)).toBeVisible();
    await expectStepStates(page, ["done", "done", "current"]);
    const openRecurring = closeRegion(page).getByRole("link", { name: "Open recurring" });
    await expect(openRecurring).toHaveAttribute("href", "/recurring");
    await openRecurring.click();
    await expect(page.getByTestId("recurring-content")).toBeVisible();

    await page.goto(`/?month=${month}`);
    await expect(closeRegion(page)).toContainText("Month ready");
    await expect(closeRegion(page).getByText("All 3 steps are done.")).toBeVisible();
    await expect(closeRegion(page).getByRole("link", { name: "View monthly report" })).toBeVisible();
    bodyPassed = true;
  } finally {
    await runTeardown([
      async () => {
        if (!ruleId) return;
        expect((await request.delete(`/api/recurring/${ruleId}`)).ok(), "delete recurring rule").toBeTruthy();
      },
      async () => {
        if (!manualEntryId) return;
        expect((await request.delete(`/api/manual-entries/${manualEntryId}`)).ok(), "delete manual entry").toBeTruthy();
      },
      async () => {
        if (workspaceId) await db.query("delete from workspace_members where workspace_id = $1", [workspaceId]);
      },
      async () => {
        if (workspaceId) await db.query("delete from workspaces where id = $1", [workspaceId]);
      },
      () => db.end(),
    ], { bodyPassed });
  }
});

test("a waiting card is skipped, undone, stopped, and expected again from Home", async ({ page }) => {
  test.skip(!process.env.TEST_DATABASE_URL, "Requires the local test database to create the card workspace.");
  await page.setViewportSize({ width: 1280, height: 900 });
  const db = await connectTestDatabase();
  const [twoMonthsAgo, lastMonth, thisMonth, nextMonth] = [-2, -1, 0, 1].map(utcMonthFromNow);
  let cleanup: (() => Promise<void>) | null = null;
  let bodyPassed = false;

  try {
    const fixture = await createCardWorkspace(db, {
      name: `Card close ${randomUUID().slice(0, 8)}`,
      extraMemberNames: ["Member Two"],
      cards: [
        { name: "Card Alpha", transactionMonths: [twoMonthsAgo, lastMonth, thisMonth] },
        { name: "Card Beta", ownerIndex: 1, transactionMonths: [twoMonthsAgo] },
      ],
    });
    cleanup = fixture.cleanup;
    const beta = statementLine(page, "Card Beta");
    const status = closeRegion(page).getByRole("status");

    await page.goto(`/?month=${lastMonth}`);
    await expect(status).toHaveText(`${monthLabel(lastMonth)}: 1 statement waiting.`);
    await expect(closeRegion(page)).toContainText("1 statement waiting");
    await expect(statementLine(page, "Card Alpha")).toContainText("Received");
    await expect(statementLine(page, "Card Alpha")).toContainText("1 transaction");
    await expect(beta).toContainText("Card Beta · Member Two");
    await expect(beta).toHaveAttribute("data-line-status", "waiting");
    const betaMenu = beta.getByRole("button", { name: "More actions for Card Beta (Member Two)" });
    await expect(betaMenu).toHaveCount(0);

    await beta.getByRole("button", { name: "Skip Card Beta (Member Two) this month" }).click();
    await expect(beta).toHaveAttribute("data-line-status", "skipped");
    await expect(betaMenu).toBeVisible();
    await expect(closeRegion(page)).toContainText("Month ready");
    await expect(status).toHaveText("All 3 steps are done.");
    const undo = beta.getByRole("button", { name: "Undo skip for Card Beta (Member Two)" });
    await expect(undo).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(beta).toHaveAttribute("data-line-status", "waiting");
    await expect(status).toHaveText(`${monthLabel(lastMonth)}: 1 statement waiting.`);
    await expect(beta.getByRole("button", { name: /^Skip Card Beta/ })).toBeFocused();
    await expect(betaMenu).toHaveCount(0);
    expect((await db.query("select 1 from month_close_skips where workspace_id = $1", [fixture.workspaceId])).rowCount).toBe(0);

    await page.goto(`/?month=${thisMonth}`);
    await expect(status).toHaveText(`${monthLabel(thisMonth)}: 1 statement due this month.`);
    await expect(closeRegion(page)).not.toContainText("statement waiting");
    await expect(closeRegion(page)).toContainText("1 due this month");
    await expect(beta).toContainText("Due this month");
    await expect(beta).not.toContainText("after month end");
    await expect(betaMenu).toHaveCount(0);
    const skipBeta = beta.getByRole("button", { name: "Skip Card Beta (Member Two) this month" });
    await skipBeta.click();
    await expect(beta).toHaveAttribute("data-line-status", "skipped");
    await expect(closeRegion(page)).toContainText("Month ready");
    await expect(undo).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(beta).toHaveAttribute("data-line-status", "due");
    await expect(status).toHaveText(`${monthLabel(thisMonth)}: 1 statement due this month.`);
    await expect(skipBeta).toBeFocused();

    await skipBeta.click();
    await expect(beta).toHaveAttribute("data-line-status", "skipped");
    await betaMenu.click();
    await page.getByRole("menuitem", { name: "Stop expecting this card" }).click();
    await expect(beta).toContainText(`Expected through ${monthLabel(thisMonth)}`);
    await expect(beta.getByRole("button", { name: "Expect again: Card Beta (Member Two)" })).toBeFocused();

    await page.goto(`/?month=${nextMonth}`);
    await expect(beta).toHaveAttribute("data-line-status", "not_expected");
    await expect(closeRegion(page)).not.toContainText("due this month");
    await expect(beta).toContainText(`Not expected after ${monthLabel(thisMonth)}`);
    await beta.getByRole("button", { name: "Expect again: Card Beta (Member Two)" }).click();
    await expect(beta).toHaveAttribute("data-line-status", "upcoming");
    await expect(beta).toContainText(`Upcoming Expected once ${monthLabel(nextMonth)} begins`);
    await expect(beta.getByRole("button", { name: /^Skip/ })).toHaveCount(0);
    await expect(betaMenu).toBeFocused();
    const { rows: [card] } = await db.query("select expected_until_month from financial_accounts where id = $1", [fixture.cardIds["Card Beta"]]);
    expect(card.expected_until_month).toBeNull();
    bodyPassed = true;
  } finally {
    await runTeardown([async () => cleanup?.(), () => db.end()], { bodyPassed });
  }
});

test("a variable rule waits for its amount, rejects an invalid one, and is entered or skipped from Home", async ({ page }) => {
  test.skip(!process.env.TEST_DATABASE_URL, "Requires the local test database to create the workspace.");
  await page.setViewportSize({ width: 1280, height: 900 });
  const db = await connectTestDatabase();
  const [twoMonthsAgo, lastMonth] = [-2, -1].map(utcMonthFromNow);
  const title = `משכורת ${randomUUID().slice(0, 8)}`;
  let ruleId: string | null = null;
  let cleanup: (() => Promise<void>) | null = null;
  let bodyPassed = false;

  try {
    const fixture = await createCardWorkspace(db, {
      name: `Variable close ${randomUUID().slice(0, 8)}`,
      extraMemberNames: ["Member Two"],
      cards: [{ name: "Card Alpha", transactionMonths: [twoMonthsAgo, lastMonth] }],
    });
    cleanup = fixture.cleanup;
    ruleId = await insertMonthlyRule(db, fixture.workspaceId, title, twoMonthsAgo, true);
    const line = recurringLine(page, title);
    const status = closeRegion(page).getByRole("status");

    await page.goto(`/?month=${lastMonth}`);
    await expect(line).toHaveAttribute("data-line-status", "waiting");
    await expect(line).toContainText("Waiting");
    await expect(closeStep(page, "Confirm recurring")).toContainText("1 recurring amount to enter");
    await expect(status).toHaveText(`${monthLabel(lastMonth)}: 1 recurring entry waiting.`);
    await expect(closeRegion(page).getByRole("link", { name: "Enter recurring amounts" })).toHaveAttribute("href", "#month-close-recurring");

    await line.getByRole("button", { name: `Enter amount for ${title}` }).click();
    const dialog = page.getByRole("dialog", { name: `Amount for ${title}` });
    const amount = dialog.getByLabel(`${monthLabel(lastMonth)} amount (ILS)`);
    await expect(amount).toBeFocused();
    await expect(amount).toHaveValue("100.00");
    await amount.fill("12.345");
    await dialog.getByRole("button", { name: "Save amount" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Use at most 2 decimal places.");
    await expect(amount).toHaveAttribute("aria-invalid", "true");
    await amount.fill("1,234.5");
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(line).toHaveAttribute("data-line-status", "entered");
    await expect(line).toContainText("1,234.50");
    await expect(closeRegion(page)).toContainText("Month ready");
    const { rows: [entered] } = await db.query(
      "select original_amount from manual_entries where source_type = 'recurring_generated' and source_id = $1 and event_date = $2",
      [ruleId, `${lastMonth}-01`],
    );
    expect(Number(entered.original_amount)).toBe(1234.5);

    await page.goto(`/?month=${twoMonthsAgo}`);
    await expect(line).toHaveAttribute("data-line-status", "waiting");
    await line.getByRole("button", { name: `Skip ${title} this month` }).click();
    await expect(line).toHaveAttribute("data-line-status", "skipped");
    await expect(status).toHaveText("All 3 steps are done.");
    await expect(line.getByRole("button", { name: `Undo skip for ${title}` })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(line).toHaveAttribute("data-line-status", "waiting");
    await expect(status).toHaveText(`${monthLabel(twoMonthsAgo)}: 1 recurring entry waiting.`);
    await expect(line.getByRole("button", { name: `Skip ${title} this month` })).toBeFocused();
    bodyPassed = true;
  } finally {
    await runTeardown([
      async () => {
        if (!ruleId) return;
        expect((await page.request.delete(`/api/recurring/${ruleId}`)).ok(), "delete recurring rule").toBeTruthy();
      },
      async () => cleanup?.(),
      () => db.end(),
    ], { bodyPassed });
  }
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the step list toggles by keyboard and follows month navigation", async ({ page }) => {
    await page.goto("/");
    const region = closeRegion(page);
    const toggle = region.getByRole("button", { name: "Hide steps" });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const list = region.getByRole("list", { name: /^Monthly close steps for / });
    await expect(list).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-controls", await list.locator("..").getAttribute("id") ?? "");

    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(region.getByRole("button", { name: "Show steps" })).toHaveAttribute("aria-expanded", "false");
    await expect(list).toBeHidden();
    await expect(region.getByRole("button", { name: "Show steps" })).toBeFocused();

    await page.keyboard.press("Space");
    await expect(region.getByRole("button", { name: "Hide steps" })).toHaveAttribute("aria-expanded", "true");
    await expect(list).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
      .toBeLessThanOrEqual(0);

    const listName = await list.getAttribute("aria-label");
    await page.getByRole("button", { name: "Previous month" }).click();
    await expect(region.getByRole("list", { name: /^Monthly close steps for / })).not.toHaveAttribute("aria-label", listName ?? "");
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveCount(1);
  });
});
