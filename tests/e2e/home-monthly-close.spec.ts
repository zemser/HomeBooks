import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import { loadReviewData } from "./review-test-helpers";

const DEV_USER_EMAIL = "dev@finapp.local";

function closeRegion(page: Page) {
  return page.getByRole("region", { name: /^Monthly close for / });
}

function closeStep(page: Page, label: string) {
  return closeRegion(page).getByRole("listitem").filter({ hasText: label });
}

function utcMonthFromNow(offset: number) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString().slice(0, 7);
}

async function expectStepStates(page: Page, states: [string, string, string]) {
  const steps = closeRegion(page).getByRole("listitem");
  await expect(steps).toHaveCount(3);
  for (const [index, state] of states.entries()) {
    await expect(steps.nth(index)).toHaveAttribute("data-step-state", state);
  }
}

async function runTeardown(steps: Array<() => Promise<unknown>>, { bodyPassed }: { bodyPassed: boolean }) {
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

type TestDatabase = Awaited<ReturnType<typeof connectTestDatabase>>;

async function connectTestDatabase() {
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  return db;
}

async function insertMonthlyRule(
  db: TestDatabase,
  workspaceId: string,
  title: string,
  startMonth: string,
) {
  // Inserted directly so no rows are generated, as when a new month starts before anyone opens /recurring.
  const { rows: [rule] } = await db.query(
    "insert into manual_recurring_expenses (workspace_id, title, event_kind, classification_type) values ($1, $2, 'expense', 'shared') returning id",
    [workspaceId, title],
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
    ruleId = await insertMonthlyRule(db, membership.workspace_id, `ביטוח ${randomUUID().slice(0, 8)}`, month!);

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
    await expect(closeRegion(page).getByText("Step 3 of 3: Confirm recurring & review report.")).toBeVisible();
    await expect(closeStep(page, "Confirm recurring")).toContainText("1 recurring rule is not added");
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
  const monthLabel = new Date(`${month}-01T00:00:00Z`).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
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
    await expect(closeRegion(page).getByRole("list")).toBeHidden();

    ruleId = await insertMonthlyRule(db, workspaceId!, `שכר דירה ${suffix}`, month);
    await page.reload();
    await expect(closeRegion(page).getByText(`${monthLabel} · Recurring not added`)).toBeVisible();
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
    await expect(region.getByRole("list")).not.toHaveAttribute("aria-label", listName ?? "");
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveCount(1);
  });
});
