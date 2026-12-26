import { expect, test } from "@playwright/test";

import { duplicateMerchantGroup, loadReviewData } from "./review-test-helpers";

test.describe("transaction review workflow", () => {
  test("bulk classification requires confirmation and Undo restores every selected row", async ({
    page,
  }) => {
    const before = await loadReviewData(page);
    const transactions = before.queue.slice(0, 2);
    const category = before.categoryCatalog[0];
    test.skip(transactions.length < 2 || !category, "The bulk test needs two rows and a category.");

    let undoBatchId: string | undefined;
    try {
      await page.goto("/transactions/review");
      for (const transaction of transactions) {
        const row = page.locator(`[data-review-transaction-id="${transaction.id}"]`);
        await row.getByRole("checkbox").check();
      }

      await expect(page.getByRole("button", { name: "Classify selected", exact: true })).toHaveCount(0);
      const panel = page.getByRole("article").filter({
        has: page.getByRole("heading", { name: "2 transactions", exact: true }),
      });
      await expect(panel).toBeVisible();
      await expect(panel.getByText("One classification applies to every marked row.")).toBeVisible();
      await panel.getByRole("radio", { name: /Shared/ }).check();
      const categoryInput = panel.getByRole("combobox", { name: "Category", exact: true });
      await categoryInput.click();
      await page.getByRole("option", { name: category.name, exact: true }).click();

      const bulkResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/transaction-classifications/bulk")
          && response.request().method() === "POST",
      );
      await panel.getByRole("button", { name: "Apply to 2 transactions", exact: true }).click();
      const bulkResponse = await bulkResponsePromise;
      expect(bulkResponse.ok()).toBeTruthy();
      const bulkPayload = (await bulkResponse.json()) as { undoBatchId?: string };
      undoBatchId = bulkPayload.undoBatchId;
      expect(undoBatchId).toBeTruthy();
      await expect(page.getByText("Classification applied to 2 transactions.")).toBeVisible();

      const nextTransactions = before.queue.slice(2, 4);
      test.skip(nextTransactions.length < 2, "The leftover-form check needs two more review rows.");
      for (const transaction of nextTransactions) {
        const row = page.locator(`[data-review-transaction-id="${transaction.id}"]`);
        await row.getByRole("checkbox").check();
      }
      const nextPanel = page.getByRole("article").filter({
        has: page.getByRole("heading", { name: "2 transactions", exact: true }),
      });
      await expect(nextPanel).toBeVisible();
      await expect(nextPanel.getByRole("radio", { name: /Shared/ })).not.toBeChecked();
      await expect(nextPanel.getByRole("combobox", { name: "Category", exact: true })).toHaveValue("");
      await nextPanel.getByRole("button", { name: "Clear marks", exact: true }).click();
      await expect(page.getByRole("heading", { name: "This transaction", exact: true })).toBeVisible();

      const classified = await loadReviewData(page);
      expect(classified.summary.queueCount).toBe(before.summary.queueCount - 2);

      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect(page.getByText("Restored 2 transactions.")).toBeVisible();
      undoBatchId = undefined;

      const after = await loadReviewData(page);
      expect(after.summary.queueCount).toBe(before.summary.queueCount);
      expect(transactions.every((item) => after.queue.some((row) => row.id === item.id))).toBeTruthy();
    } finally {
      if (undoBatchId) {
        const cleanup = await page.request.post("/api/transaction-classifications/undo", {
          data: { batchId: undoBatchId },
        });
        expect(cleanup.ok()).toBeTruthy();
      }
    }
  });

  test("command enter with two marks posts the bulk classification", async ({ page }) => {
    const before = await loadReviewData(page);
    const transactions = before.queue.slice(0, 2);
    test.skip(transactions.length < 2, "The shortcut bulk test needs two review rows.");

    let undoBatchId: string | undefined;
    try {
      await page.goto("/transactions/review");
      for (const transaction of transactions) {
        await page.locator(`[data-review-transaction-id="${transaction.id}"]`).getByRole("checkbox").check();
      }
      const panel = page.getByRole("article").filter({
        has: page.getByRole("heading", { name: "2 transactions", exact: true }),
      });
      await panel.getByRole("heading", { name: "2 transactions", exact: true }).click();
      await page.keyboard.press("2");
      await expect(panel.getByRole("radio", { name: /Shared/ })).toBeChecked();

      const bulkResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/transaction-classifications/bulk")
          && response.request().method() === "POST",
      );
      await page.keyboard.press("ControlOrMeta+Enter");
      const bulkResponse = await bulkResponsePromise;
      expect(bulkResponse.ok()).toBeTruthy();
      const posted = bulkResponse.request().postDataJSON() as { transactionIds?: string[] };
      expect(posted.transactionIds?.slice().sort()).toEqual(transactions.map((item) => item.id).sort());
      const payload = (await bulkResponse.json()) as { undoBatchId?: string };
      undoBatchId = payload.undoBatchId;
    } finally {
      if (undoBatchId) {
        const cleanup = await page.request.post("/api/transaction-classifications/undo", {
          data: { batchId: undoBatchId },
        });
        expect(cleanup.ok()).toBeTruthy();
      }
    }
  });

  test("similar merchants prefill the wide panel without opening a dialog", async ({ page }) => {
    const before = await loadReviewData(page);
    const group = duplicateMerchantGroup(before.queue);
    test.skip(!group, "Similar merchants need two rows with the same merchant.");

    await page.goto("/transactions/review");
    await page.locator(`[data-review-transaction-id="${group![0]!.id}"]`).click();
    const singlePanel = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "This transaction", exact: true }),
    });
    await singlePanel.getByRole("radio", { name: /Shared/ }).check();
    await singlePanel.getByRole("button", { name: /Mark and classify together/ }).click();

    await expect(page.getByRole("dialog", { name: "Classify selected" })).toHaveCount(0);
    const batchPanel = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: /\d+ transactions/ }),
    });
    await expect(batchPanel.getByRole("radio", { name: /Shared/ })).toBeChecked();
  });
});

test.describe("stacked review batch", () => {
  test.use({ viewport: { width: 960, height: 800 } });

  test("one marked row still saves only that row", async ({ page }) => {
    const before = await loadReviewData(page);
    test.skip(before.queue.length < 1, "The stacked hint needs a review row.");

    await page.goto("/transactions/review");
    const transaction = before.queue[0]!;
    await page.locator(`[data-review-transaction-id="${transaction.id}"]`).getByRole("checkbox").check();

    const panel = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "This transaction", exact: true }),
    });
    await expect(panel.getByText("Check more rows to classify them together in this panel.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Classify selected", exact: true })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Batch classification" })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: /Save and next|Save classification/ })).toBeVisible();
  });

  test("two marked rows open the dialog from the bottom bar", async ({ page }) => {
    const before = await loadReviewData(page);
    const transactions = before.queue.slice(0, 2);
    test.skip(transactions.length < 2, "The stacked batch bar needs two review rows.");

    await page.goto("/transactions/review");
    for (const transaction of transactions) {
      await page.locator(`[data-review-transaction-id="${transaction.id}"]`).getByRole("checkbox").check();
    }

    const panel = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "This transaction", exact: true }),
    });
    await expect(panel.getByText("Saving here classifies this row only.")).toBeVisible();
    await expect(panel.getByRole("heading", { name: /\d+ transactions/ })).toHaveCount(0);

    const bar = page.getByRole("region", { name: "Batch classification" });
    await expect(bar.getByText("2 marked")).toBeVisible();
    const nav = page.locator(".app-mobile-nav");
    const barBox = await bar.boundingBox();
    const navBox = await nav.boundingBox();
    expect(barBox).toBeTruthy();
    expect(navBox).toBeTruthy();
    const gap = navBox!.y - (barBox!.y + barBox!.height);
    expect(gap).toBeGreaterThanOrEqual(4);
    expect(gap).toBeLessThanOrEqual(16);

    await bar.getByRole("button", { name: "Classify selected", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Classify selected" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Apply to selected", exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toBeHidden();
  });

  test("similar merchants open the dialog with the single-row prefill", async ({ page }) => {
    const before = await loadReviewData(page);
    const group = duplicateMerchantGroup(before.queue);
    test.skip(!group, "Similar merchants need two rows with the same merchant.");

    await page.goto("/transactions/review");
    await page.locator(`[data-review-transaction-id="${group![0]!.id}"]`).click();
    const panel = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "This transaction", exact: true }),
    });
    await panel.getByRole("radio", { name: /Shared/ }).check();
    await panel.getByRole("button", { name: /Mark and classify together/ }).click();

    const dialog = page.getByRole("dialog", { name: "Classify selected" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("radio", { name: /Shared/ })).toBeChecked();
    await expect(panel.getByText("Saving here classifies this row only.")).toBeVisible();
  });
});

test.describe("phone review batch dialog", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the dock hides under the open dialog and outside taps keep the form", async ({ page }) => {
    const before = await loadReviewData(page);
    const transactions = before.queue.slice(0, 2);
    test.skip(transactions.length < 2, "The phone batch dialog needs two review rows.");

    await page.goto("/transactions/review");
    for (const transaction of transactions) {
      await page.locator(`[data-review-transaction-id="${transaction.id}"]`).getByRole("checkbox").check();
    }

    const dock = page.getByRole("region", { name: "Batch classification" });
    const classifySelected = dock.getByRole("button", { name: "Classify selected", exact: true });
    await classifySelected.click();
    const dialog = page.getByRole("dialog", { name: "Classify selected" });
    await expect(dialog).toBeVisible();
    await expect(dock).toBeHidden();

    await dialog.getByRole("radio", { name: /Shared/ }).check();
    await page.mouse.click(8, 8);
    await page.mouse.click(195, 838);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("radio", { name: /Shared/ })).toBeChecked();

    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(dock.getByText("2 marked")).toBeVisible();
    await expect(classifySelected).toBeFocused();

    await classifySelected.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(classifySelected).toBeFocused();

    await classifySelected.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(classifySelected).toBeFocused();
  });
});
