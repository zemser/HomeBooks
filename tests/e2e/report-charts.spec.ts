import { expect, test, type Locator } from "@playwright/test";

import { resolveSeedMonths } from "../../scripts/seed-local-household.mjs";

// These tests read the household that `npm run seed:local` imports for the last full calendar month.
const seedMonth = resolveSeedMonths().months.anchor;
const seedYear = seedMonth.getFullYear();
const seedMonthKey = `${seedYear}-${String(seedMonth.getMonth() + 1).padStart(2, "0")}`;
const seedMonthLabel = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(seedMonth);
const seedMonthShortLabel = new Intl.DateTimeFormat("en", { month: "short" }).format(seedMonth);
const seedCategory = "Groceries";

async function clickBarAlignedWithTick(chart: Locator, tick: Locator, axis: "x" | "y") {
  const tickBox = await tick.boundingBox();
  expect(tickBox, "axis label is rendered").toBeTruthy();
  const tickCenter = axis === "x" ? tickBox!.x + tickBox!.width / 2 : tickBox!.y + tickBox!.height / 2;
  const bars = chart.locator(".recharts-bar-rectangle path");
  let nearest: { index: number; distance: number; size: number } | undefined;
  for (let index = 0; index < await bars.count(); index += 1) {
    const box = await bars.nth(index).boundingBox();
    if (!box || box.width < 1 || box.height < 1) continue;
    const distance = Math.abs(axis === "x" ? box.x + box.width / 2 - tickCenter : box.y + box.height / 2 - tickCenter);
    if (!nearest || distance < nearest.distance) nearest = { index, distance, size: axis === "x" ? box.width : box.height };
  }
  const tickHalfExtent = (axis === "x" ? tickBox!.width : tickBox!.height) / 2;
  expect(nearest && nearest.distance < Math.max(nearest.size, tickHalfExtent), `a visible bar lines up with the "${await tick.textContent()}" label`).toBeTruthy();
  await bars.nth(nearest!.index).click();
}

for (const mobile of [false, true]) test.describe(mobile ? "mobile" : "desktop", () => {
  test.use({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 } });

  test("Year chart month labels and bars open that month", async ({ page }) => {
    const yearUrl = `/reports?view=year&month=${seedMonthKey}&mode=payment_date`;
    const chart = page.getByRole("img", { name: /^Bar chart of income and total spent/ });
    const monthTick = chart.locator(".recharts-xAxis-tick-labels text").filter({ hasText: new RegExp(`^${seedMonthShortLabel}$`) });
    const reportMonth = page.getByRole("button", { name: `Report month, ${seedMonthLabel}`, exact: true });

    await page.goto(yearUrl);
    await expect(monthTick).toBeVisible();
    await monthTick.click();
    await expect(page).toHaveURL(new RegExp(`view=month&month=${seedMonthKey}&mode=payment_date`));
    await expect(reportMonth).toBeVisible();

    await page.goto(yearUrl);
    await expect(monthTick).toBeVisible();
    await clickBarAlignedWithTick(chart, monthTick, "x");
    await expect(page).toHaveURL(new RegExp(`view=month&month=${seedMonthKey}&mode=payment_date`));
    await expect(reportMonth).toBeVisible();
  });

  test("Month chart bars set the same drilldown filter as the table and survive reload", async ({ page }) => {
    const monthUrl = `/reports?view=month&month=${seedMonthKey}&mode=payment_date`;
    const heading = page.locator("#line-items");
    const categories = page.locator(mobile ? ".scope-category-cards" : ".scope-matrix-table");
    const tableControl = categories.getByRole("button", { name: seedCategory, exact: true });
    const chart = page.getByRole("img", { name: /^Bar chart of spending by category/ });
    const categoryTick = chart.locator(".recharts-yAxis-tick-labels text").filter({ hasText: new RegExp(`^${seedCategory}$`) });

    await page.goto(monthUrl);
    await tableControl.click();
    await expect(heading).toHaveText(`Included line items · ${seedCategory}`);
    const tableFilter = new URL(page.url()).searchParams;
    expect(tableFilter.get("kind")).toBe("expense");
    expect(tableFilter.get("category")).toBeTruthy();

    await page.goto(monthUrl);
    await expect(heading).toHaveText("Included line items · All items");
    await expect(categoryTick).toBeVisible();
    await clickBarAlignedWithTick(chart, categoryTick, "y");
    await expect(heading).toHaveText(`Included line items · ${seedCategory}`);
    await expect(tableControl).toHaveAttribute("aria-pressed", "true");
    const chartFilter = new URL(page.url()).searchParams;
    expect(chartFilter.get("kind")).toBe(tableFilter.get("kind"));
    expect(chartFilter.get("category")).toBe(tableFilter.get("category"));
    expect(chartFilter.get("member")).toBe(tableFilter.get("member"));

    await page.reload();
    await expect(heading).toHaveText(`Included line items · ${seedCategory}`);
    await expect(tableControl).toHaveAttribute("aria-pressed", "true");
    expect(new URL(page.url()).searchParams.get("category")).toBe(tableFilter.get("category"));
  });
});
