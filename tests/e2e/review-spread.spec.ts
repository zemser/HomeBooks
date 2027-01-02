import { expect, test } from "@playwright/test";

import { loadReviewData } from "./review-test-helpers";

test.describe("spreading a charge in Review", () => {
  test("Spread over months saves the category and split in one request; batch mode hides it", async ({ page }) => {
    const before = await loadReviewData(page);
    const queue = before.queue as Array<(typeof before.queue)[number] & { normalizedAmount: string | null }>;
    const transaction = queue.find((item) => item.normalizedAmount);
    test.skip(!transaction || queue.length < 2, "The spread test needs two rows and a converted amount.");

    let undoBatchId: string | undefined;
    try {
      await page.goto(`/transactions/review?transactionId=${transaction!.id}`);
      const panel = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "This transaction" }) });
      const countsIn = panel.getByRole("radiogroup", { name: "Counts in" });
      await expect(countsIn.getByRole("radio", { name: "This month" })).toHaveAttribute("aria-checked", "true");
      await countsIn.getByRole("radio", { name: "Spread over months" }).click();
      await panel.getByRole("radio", { name: /Transfer/ }).check();
      await expect(countsIn).toHaveCount(0);
      await expect(panel.getByText(/Switch back to keep the spread/)).toBeVisible();
      await panel.getByRole("radio", { name: /Shared/ }).check();
      await expect(countsIn.getByRole("radio", { name: "Spread over months" })).toHaveAttribute("aria-checked", "true");
      await expect(panel.getByText(/× 2$|\+/).first()).toBeVisible();
      await expect(panel.getByRole("button", { name: "Edit amounts" })).toBeVisible();

      const allocationCalls: string[] = [];
      page.on("request", (request) => {
        if (request.url().includes("/api/transaction-allocations")) allocationCalls.push(request.url());
      });
      const saveResponsePromise = page.waitForResponse(
        (response) => response.url().endsWith("/api/transaction-classifications") && response.request().method() === "POST",
      );
      await panel.getByRole("button", { name: /Save and next|Save classification/ }).click();
      const saveResponse = await saveResponsePromise;
      expect(saveResponse.ok()).toBeTruthy();
      expect(saveResponse.request().postDataJSON().allocation.reportingMode).toBe("allocated_period");
      undoBatchId = ((await saveResponse.json()) as { undoBatchId?: string }).undoBatchId;
      expect(allocationCalls).toEqual([]);

      const saved = await page.request.get(`/api/imports/review?transactionId=${transaction!.id}&page=1&pageSize=1`);
      const savedPayload = (await saved.json()) as {
        focusTransaction?: { allocation?: { reportingMode: string; reportMonths: string[] } };
      };
      expect(savedPayload.focusTransaction?.allocation?.reportingMode).toBe("allocated_period");
      expect(savedPayload.focusTransaction?.allocation?.reportMonths).toHaveLength(2);

      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect(page.getByText(/^Restored /)).toBeVisible();
      undoBatchId = undefined;

      await page.goto("/transactions/review");
      for (const row of queue.slice(0, 2)) {
        await page.locator(`[data-review-transaction-id="${row.id}"]`).getByRole("checkbox").check();
      }
      await expect(page.getByRole("radiogroup", { name: "Counts in" })).toHaveCount(0);
      await expect(page.getByText("To spread a bill over several months, review it on its own.")).toBeVisible();
    } finally {
      if (undoBatchId) {
        await page.request.post("/api/transaction-classifications/undo", { data: { batchId: undoBatchId } });
      }
    }
  });

  test("a charge waiting for its exchange rate shows the spread and why it is blocked", async ({ page }) => {
    const { queue } = await loadReviewData(page);
    const pending = (queue as Array<(typeof queue)[number] & { valuationState?: string }>).find(
      (item) => item.valuationState === "pending",
    );
    test.skip(!pending, "The seeded review queue has no charge waiting for a rate.");

    await page.goto(`/transactions/review?transactionId=${pending!.id}`);
    const countsIn = page.getByRole("radiogroup", { name: "Counts in" });
    await expect(countsIn.getByRole("radio", { name: "Spread over months" })).toBeDisabled();
    await expect(countsIn).toHaveAccessibleDescription(/once its exchange rate arrives/);
  });
});
