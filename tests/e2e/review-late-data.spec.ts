import { expect, test, type Page } from "@playwright/test";

import { loadReviewData } from "./review-test-helpers";

/** Makes the server send the Review page again, and waits until it has been applied. */
async function resendReviewPage(page: Page) {
  const response = page.waitForResponse(
    (candidate) =>
      new URL(candidate.url()).pathname === "/transactions/review"
      && candidate.request().headers()["rsc"] === "1"
      && !candidate.request().headers()["next-router-prefetch"],
  );
  await page.evaluate(() => {
    (window as unknown as { next: { router: { refresh: () => void } } }).next.router.refresh();
  });
  await (await response).finished();
  // The payload renders in a transition after the response ends.
  await page.waitForTimeout(500);
}

test.describe("late Review data", () => {
  test("keeps the open row and marked rows when the page data arrives again", async ({ page }) => {
    const { queue } = await loadReviewData(page);
    test.skip(queue.length < 3, "The late data test needs three review rows.");

    await page.goto("/transactions/review");
    const rows = page.locator("[data-review-transaction-id]");
    // The board resizes once when the page becomes interactive, so a click at that
    // moment can miss the row. Retry until the row is open.
    await expect(async () => {
      await rows.nth(2).click();
      await expect(rows.nth(2)).toHaveAttribute("aria-current", "true", { timeout: 500 });
    }).toPass();

    await resendReviewPage(page);
    await expect(rows.nth(2)).toHaveAttribute("aria-current", "true");

    await rows.nth(1).getByRole("checkbox").check();
    await rows.nth(2).getByRole("checkbox").check();
    await resendReviewPage(page);
    await expect(rows.nth(1).getByRole("checkbox")).toBeChecked();
    await expect(rows.nth(2).getByRole("checkbox")).toBeChecked();
    await expect(rows.nth(2)).toHaveAttribute("aria-current", "true");
  });
});
