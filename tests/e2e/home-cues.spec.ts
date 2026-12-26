import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

// The seeded tests read the investment snapshot that `npm run seed:local` saves two months back, so it is stale.

const DEV_USER_EMAIL = "dev@finapp.local";

function portfolioCard(page: Page) {
  return page.getByTestId("home-portfolio-card");
}

function recurringCue(page: Page) {
  return page.getByTestId("home-recurring-cue");
}

function utcMonthFromNow(offset: number) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)).toISOString().slice(0, 7);
}

for (const mobile of [false, true]) test.describe(mobile ? "mobile" : "desktop", () => {
  test.use({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 } });

  test("Home shows the portfolio total from /investments and a recurring cue", async ({ page }) => {
    await page.goto("/investments");
    const investmentsTotal = page
      .getByRole("region", { name: "Portfolio summary" })
      .locator("span.tabular-nums-lining[dir='ltr']")
      .first();
    await expect(investmentsTotal).toBeVisible();
    const expectedTotal = (await investmentsTotal.textContent())?.trim() ?? "";
    expect(expectedTotal).not.toBe("");

    await page.goto("/");
    await expect(page.getByTestId("home-content")).toBeVisible();
    const card = portfolioCard(page);
    await expect(card.getByRole("heading", { name: "Portfolio", level: 3 })).toBeVisible();
    await expect(card.getByTestId("home-portfolio-total").locator("span.tabular-nums-lining").first())
      .toHaveText(expectedTotal);
    await expect(card.getByRole("note")).toContainText(/(hasn't|haven't) been updated in over 45 days/);
    await expect(card.getByRole("link", { name: "Review accounts" })).toHaveAttribute(
      "href",
      "/investments?view=accounts",
    );

    const cue = recurringCue(page);
    await expect(cue.getByRole("heading", { name: /^Recurring in /, level: 3 })).toBeVisible();
    await expect(cue.getByText(/No recurring rules|added|not yet added|awaiting currency conversion/).first())
      .toBeVisible();
    await expect(cue.getByRole("link", { name: "Open recurring" })).toHaveAttribute("href", "/recurring");
    await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveCount(1);
  });
});

test("a solo workspace shows the portfolio empty state and every recurring state", async ({ page }) => {
  test.skip(!process.env.TEST_DATABASE_URL, "Requires the local test database to create the solo workspace.");
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  const suffix = randomUUID().slice(0, 8);
  const ruleTitle = `שכר דירה ${suffix}`;
  const month = utcMonthFromNow(0);
  const nextMonth = utcMonthFromNow(1);
  let workspaceId: string | null = null;
  let ruleId: string | null = null;

  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    const { rows: [workspace] } = await db.query(
      "insert into workspaces (name, base_currency) values ($1, 'ILS') returning id",
      [`Home cues ${suffix}`],
    );
    workspaceId = workspace.id;
    await db.query(
      "insert into workspace_members (workspace_id, user_id, role) select $1, id, 'owner' from users where email = $2",
      [workspaceId, DEV_USER_EMAIL],
    );

    await page.goto(`/?month=${month}`);
    await expect(page.getByText(`Home cues ${suffix}`).first()).toBeVisible();
    await expect(portfolioCard(page).getByRole("heading", { name: "No investment snapshot yet" })).toBeVisible();
    await expect(recurringCue(page)).toContainText("No recurring rules");

    const created = await page.request.post("/api/recurring", {
      data: {
        title: ruleTitle,
        eventKind: "expense",
        classificationType: "shared",
        effectiveStartMonth: `${month}-01`,
        amount: 100,
        currency: "ILS",
        normalizationMode: "none",
        recurrenceRule: "monthly",
      },
    });
    expect(created.ok(), await created.text()).toBe(true);
    const { rows: [rule] } = await db.query(
      "select id from manual_recurring_expenses where workspace_id = $1 and title = $2",
      [workspaceId, ruleTitle],
    );
    ruleId = rule.id;

    await page.reload();
    await expect(recurringCue(page)).toContainText("1 rule added");

    await page.goto(`/?month=${nextMonth}`);
    await expect(recurringCue(page)).toContainText("1 not yet added");
    await expect(recurringCue(page).getByText(ruleTitle)).toBeVisible();

    await db.query(
      "update manual_entries set valuation_state = 'pending' where workspace_id = $1 and source_id = $2",
      [workspaceId, ruleId],
    );
    await page.goto(`/?month=${month}`);
    await expect(recurringCue(page)).toContainText("1 awaiting currency conversion");
  } finally {
    if (ruleId) {
      await page.request.delete(`/api/recurring/${ruleId}`);
    }
    if (workspaceId) {
      await db.query("delete from workspace_members where workspace_id = $1", [workspaceId]);
      await db.query("delete from workspaces where id = $1", [workspaceId]);
    }
    await db.end();
  }
});
