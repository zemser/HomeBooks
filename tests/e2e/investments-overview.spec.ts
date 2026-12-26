import { expect, test, type Locator, type Page } from "@playwright/test";

// These tests read the investment snapshot that `npm run seed:local` saves two months back, so it is stale.

async function clickVisiblePointOf(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const handle = await target.elementHandle();
  expect(handle, "chart segment is rendered").toBeTruthy();
  const point = await handle!.evaluate((element) => {
    const box = element.getBoundingClientRect();
    for (let row = 1; row < 10; row += 1) {
      for (let column = 1; column < 10; column += 1) {
        const x = box.left + (box.width * column) / 10;
        const y = box.top + (box.height * row) / 10;
        const hit = document.elementFromPoint(x, y);
        if (hit && (hit === element || element.contains(hit))) return { x, y };
      }
    }
    return null;
  });
  expect(point, "a point on the chart segment is clickable").toBeTruthy();
  await page.mouse.click(point!.x, point!.y);
}

function assetMixLegendRows(page: Page) {
  return page.getByRole("list", { name: "Asset classes" }).getByRole("button");
}

async function readLegendRow(row: Locator) {
  const label = (await row.getByTestId("asset-mix-legend-label").textContent())?.trim() ?? "";
  const share = (await row.getByTestId("asset-mix-legend-share").textContent())?.trim() ?? "";
  return { label, share };
}

function readChartSegments(chartLabel: string) {
  const segmentList = chartLabel.match(/^Donut chart of the asset mix: (.*)\. The list below/)?.[1] ?? "";
  return segmentList.split(", ").map((segment) => {
    const separatorIndex = segment.lastIndexOf(" ");
    return { label: segment.slice(0, separatorIndex), share: segment.slice(separatorIndex + 1) };
  });
}

async function expectHoldingsFilteredBy(page: Page, label: string) {
  await expect(page).toHaveURL(/view=holdings/);
  await expect(page.getByTestId("investment-holdings")).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Filter by asset class" }).getByRole("button", { name: label, pressed: true }),
  ).toBeVisible();
}

for (const mobile of [false, true]) test.describe(mobile ? "mobile" : "desktop", () => {
  test.use({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 } });

  test("asset mix chart and legend agree, and both filter holdings", async ({ page }) => {
    await page.goto("/investments");
    const chart = page.getByRole("img", { name: /^Donut chart of the asset mix/ });
    await expect(chart).toBeVisible();

    const rows = assetMixLegendRows(page);
    const rowCount = await rows.count();
    const legendRows: { label: string; share: string }[] = [];
    for (let index = 0; index < rowCount; index += 1) legendRows.push(await readLegendRow(rows.nth(index)));

    const segments = readChartSegments((await chart.getAttribute("aria-label")) ?? "");
    expect(segments.length).toBeGreaterThan(1);
    for (const segment of segments) expect(legendRows).toContainEqual(segment);
    await expect(chart.locator(".recharts-pie-sector")).toHaveCount(segments.length);

    await rows.nth(0).click();
    await expectHoldingsFilteredBy(page, legendRows[0].label);

    await page.goto("/investments");
    await expect(chart).toBeVisible();
    await clickVisiblePointOf(page, chart.locator(".recharts-pie-sector path").nth(1));
    await expectHoldingsFilteredBy(page, segments[1].label);
  });

  test("every position and account row has a share bar and the stale snapshot shows a warning", async ({ page }) => {
    await page.goto("/investments");

    const staleWarning = page.getByRole("note").filter({ hasText: "been updated in over 45 days" });
    await expect(staleWarning).toBeVisible();
    await expect(staleWarning).toContainText("Needs an update");
    await expect(staleWarning.getByRole("button", { name: "Review accounts" })).toBeVisible();

    for (const sectionName of ["Largest positions", "By account"]) {
      const section = page.getByRole("region", { name: sectionName });
      const items = section.getByRole("listitem");
      const itemCount = await items.count();
      expect(itemCount).toBeGreaterThan(0);
      for (let index = 0; index < itemCount; index += 1) {
        await expect(items.nth(index).getByTestId("share-bar")).toHaveCount(1);
      }
    }

    await page.getByRole("tab", { name: /Accounts/ }).click();
    await expect(page).toHaveURL(/view=accounts/);
    await expect(page.getByTestId("investment-account-tile").first()).toContainText("Needs an update");
  });
});
