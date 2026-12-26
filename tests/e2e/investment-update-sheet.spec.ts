import { expect, test } from "@playwright/test";

function buildPreviewResponse() {
  const names = [
    ["ALPHABET INC-CL A", "60032877", 15293.42, 2.72],
    ["AMAZON COM INC", "108092", 10128.15, 1.8],
    ["ASML HOLDING NV-NY REG SHS", "1056472", 4322.8, 0.77],
    ["CHEVRON CORP (CVX)", "60081155", 12576.1, 2.24],
    ["GLOBAL X DEFENSE TECH ETF", "60624780", 11836.5, 2.1],
    ["ISHARES CORE S&P 500 UCITS ETF ACCUMULATING", "1159250", 198420.33, 35.29],
    ["ISHARES MSCI WORLD UCITS ETF", "1159235", 142110.12, 25.27],
    ["MICROSOFT CORP", "60012345", 34890.0, 6.21],
    ["NVIDIA CORP", "60054321", 29540.0, 5.25],
    ["APPLE INC", "60099999", 21320.0, 3.79],
    ["BERKSHIRE HATHAWAY INC-CL B", "60088888", 18420.0, 3.28],
    ["VANGUARD FTSE ALL-WORLD UCITS ETF", "1185164", 16310.0, 2.9],
    ["JPMORGAN CHASE & CO", "60077777", 12450.0, 2.21],
    ["ELI LILLY & CO", "60066666", 9810.0, 1.74],
    ["BROADCOM INC", "60055555", 8720.0, 1.55],
    ["COSTCO WHOLESALE CORP", "60044444", 6890.0, 1.23],
    ["META PLATFORMS INC-CLASS A", "60033333", 5410.0, 0.96],
    ["CASH ILS", null, 3829.0, 0.68],
  ] as const;

  return {
    provider: "excellence",
    accountLabel: "134-607974",
    snapshotDate: "2026-11-30",
    snapshotTimestampText: "30/11/2026 17:00",
    activityPeriodStart: null,
    activityPeriodEnd: null,
    holdings: names.map(([assetName, securityId, marketValueIls, portfolioWeightPct]) => ({
      assetName,
      securityId,
      lastPrice: null,
      quantity: null,
      marketValueIls,
      marketValueNative: null,
      dailyChangePct: null,
      dailyChangeNative: null,
      costBasisPrice: null,
      gainLossPct: null,
      gainLossNative: null,
      gainLossIls: null,
      portfolioWeightPct,
      loanedQuantity: null,
      aiRecommendation: null,
      aiScore: null,
      personalNote: null,
    })),
    activities: [],
    warnings: [],
  };
}

test("expanding positions in investment upload sheet stays within sheet width", async ({ page }) => {
  await page.route("**/api/investments/preview", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(buildPreviewResponse()),
    });
  });

  await page.goto("/investments");

  const openSheetButton = page
    .getByRole("button", { name: /Update from export|Add your first investment export/i })
    .first();
  await expect(openSheetButton).toBeVisible();
  await openSheetButton.click();

  const dialog = page.getByRole("dialog", { name: "Add an export" });
  await expect(dialog).toBeVisible();

  await dialog.locator('input[type="file"]').setInputFiles({
    name: "נתוני חשבון (1).xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from("mock-xlsx"),
  });

  const positionsSummary = dialog.getByText("Positions in this file (18)");
  await expect(positionsSummary).toBeVisible();
  await positionsSummary.click();

  await expect(dialog.getByRole("columnheader", { name: "Share" })).toBeVisible();
  await expect(dialog.getByText("ALPHABET INC-CL A")).toBeVisible();

  const metrics = await dialog.evaluate((dialogNode) => {
    const sheet = dialogNode.parentElement;
    if (!sheet) {
      throw new Error("Missing the sheet around the dialog");
    }

    const buttonNamed = (name: string) =>
      Array.from(sheet.querySelectorAll<HTMLElement>("button")).find(
        (button) => button.textContent?.trim() === name,
      ) ?? null;
    const sheetRect = sheet.getBoundingClientRect();
    const closeButton = sheet.querySelector<HTMLElement>('button[aria-label="Close"]');
    const cancelButton = buttonNamed("Cancel");
    const submitButton = buttonNamed("Add account");
    const shareHeader = Array.from(sheet.querySelectorAll<HTMLElement>("th")).find(
      (cell) => cell.textContent?.trim() === "Share",
    ) ?? null;
    const overflowingScrollers = Array.from(sheet.querySelectorAll<HTMLElement>("*")).filter(
      (element) =>
        element.scrollWidth > element.clientWidth + 1
        && ["auto", "scroll"].includes(getComputedStyle(element).overflowX),
    ).length;

    return {
      scrollWidth: sheet.scrollWidth,
      clientWidth: sheet.clientWidth,
      overflowingScrollers,
      sheetLeft: sheetRect.left,
      sheetRight: sheetRect.right,
      sheetBottom: sheetRect.bottom,
      closeRight: closeButton?.getBoundingClientRect().right ?? null,
      cancelLeft: cancelButton?.getBoundingClientRect().left ?? null,
      submitRight: submitButton?.getBoundingClientRect().right ?? null,
      submitBottom: submitButton?.getBoundingClientRect().bottom ?? null,
      shareRight: shareHeader?.getBoundingClientRect().right ?? null,
    };
  });

  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.overflowingScrollers).toBe(0);
  expect(metrics.closeRight).not.toBeNull();
  expect(metrics.closeRight!).toBeLessThanOrEqual(metrics.sheetRight);
  expect(metrics.cancelLeft).not.toBeNull();
  expect(metrics.cancelLeft!).toBeGreaterThanOrEqual(metrics.sheetLeft);
  expect(metrics.submitRight).not.toBeNull();
  expect(metrics.submitRight!).toBeLessThanOrEqual(metrics.sheetRight);
  expect(metrics.submitBottom).not.toBeNull();
  expect(metrics.submitBottom!).toBeLessThanOrEqual(metrics.sheetBottom - 8);
  expect(metrics.shareRight).not.toBeNull();
  expect(metrics.shareRight!).toBeLessThanOrEqual(metrics.sheetRight);
});
