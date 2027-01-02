import { expect, test } from "@playwright/test";

import { loadReviewData } from "./review-test-helpers";

test.describe("transaction review workflow", () => {
  test("filters survive reload and Clear all returns to the default queue", { tag: "@known-failure" }, async ({ page }) => {
    const initial = await loadReviewData(page);
    const merchant = initial.queue.find((item) => item.merchantRaw?.trim())?.merchantRaw?.trim();
    test.skip(!merchant, "The seeded review queue has no searchable merchant.");

    await page.goto("/transactions/review");
    await expect(page.getByRole("heading", { name: "Transactions", exact: true })).toBeVisible();

    const search = page.getByRole("searchbox", { name: "Search" });
    await search.fill(merchant!);
    await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(merchant!);
    await expect(page.getByRole("button", { name: "Clear all filters" })).toBeVisible();

    await page.reload();
    await expect(search).toHaveValue(merchant!);
    await page.getByRole("button", { name: "Clear all filters" }).click();
    await expect(page).not.toHaveURL(/[?&]q=/);
    await expect(search).toHaveValue("");
  });

  test("filter panel closes on outside click and Escape", async ({ page }) => {
    await page.goto("/transactions/review");
    await expect(page.getByRole("heading", { name: "Transactions", exact: true })).toBeVisible();

    const filters = page.locator("details.review-filter-disclosure");
    const trigger = filters.locator(":scope > summary");
    await trigger.click();
    await expect(filters).toHaveAttribute("open", "");

    const controlHeights = await Promise.all([
      filters.locator(".import-scope-picker > summary").evaluate((element) => element.getBoundingClientRect().height),
      filters.getByLabel("Month").evaluate((element) => element.getBoundingClientRect().height),
      filters.getByLabel("Account").evaluate((element) => element.getBoundingClientRect().height),
      filters.getByLabel("Sort").evaluate((element) => element.getBoundingClientRect().height),
    ]);
    expect(new Set(controlHeights).size).toBe(1);

    await page.getByRole("searchbox", { name: "Search" }).click();
    await expect(filters).not.toHaveAttribute("open", "");

    await trigger.click();
    await expect(filters).toHaveAttribute("open", "");
    await page.keyboard.press("Escape");
    await expect(filters).not.toHaveAttribute("open", "");
    await expect(trigger).toBeFocused();
  });

  test("review table does not reserve a column for suggestions", async ({ page }) => {
    await page.goto("/transactions/review");
    await expect(page.getByRole("heading", { name: "Transactions", exact: true })).toBeVisible();

    await expect(page.getByRole("columnheader", { name: "Suggestion" })).toHaveCount(0);
    await expect(page.locator('.review-table td[data-label="Suggestion"]')).toHaveCount(0);
  });

  test("checking a row reviews that same row in the panel", async ({ page }) => {
    const before = await loadReviewData(page);
    test.skip(before.queue.length < 2, "The checkbox focus test needs two review rows.");

    await page.goto("/transactions/review");
    const firstId = before.queue[0]!.id;
    const secondId = before.queue[1]!.id;
    const currentRow = page.locator('[data-review-transaction-id][aria-current="true"]');
    await expect(currentRow).toHaveAttribute("data-review-transaction-id", firstId);

    const secondRow = page.locator(`[data-review-transaction-id="${secondId}"]`);
    await secondRow.getByRole("checkbox").check();
    await expect(currentRow).toHaveAttribute("data-review-transaction-id", secondId);
    await expect(secondRow).toHaveClass(/table-row-active/);
    await expect(secondRow).toHaveClass(/table-row-checked/);

    const merchant = (await secondRow.locator('td[data-label="Merchant"] strong').innerText()).trim();
    const panel = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "This transaction" }),
    });
    await expect(panel.getByText(merchant, { exact: true }).first()).toBeVisible();
    await expect(panel.getByText("Check more rows to classify them together in this panel.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Classify selected", exact: true })).toHaveCount(0);
    await expect(panel.getByRole("button", { name: /Save and next|Save classification/ })).toBeVisible();
  });

  test("review form infers payer from the account and only asks whose personal expense", async ({ page }) => {
    const before = await loadReviewData(page);
    test.skip(before.queue.length === 0, "The member-control test needs a review row.");

    await page.goto("/transactions/review");
    const panel = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "This transaction" }),
    });
    await expect(panel).toBeVisible();
    const hasAccountOwner = Boolean(before.queue[0]?.accountOwnerMemberId);

    await panel.getByRole("radio", { name: /Personal/ }).check();
    await expect(panel.getByRole("radio", { name: /Personal/ })).toBeChecked();
    await expect(panel.getByLabel("Whose personal expense?")).toBeVisible();
    await expect(panel.getByLabel("Paid by")).toHaveCount(hasAccountOwner ? 0 : 1);
    await expect(panel.getByLabel("Received by")).toHaveCount(0);
    if (hasAccountOwner) {
      await expect(panel.getByText(/This account belongs to/)).toBeVisible();
    }

    await panel.getByRole("radio", { name: /Shared/ }).check();
    await expect(panel.getByRole("radio", { name: /Shared/ })).toBeChecked();
    await expect(panel.getByLabel("Whose personal expense?")).toHaveCount(0);
    await expect(panel.getByLabel("Paid by")).toHaveCount(hasAccountOwner ? 0 : 1);
    await expect(panel.getByLabel("Received by")).toHaveCount(0);
    if (hasAccountOwner) {
      await expect(panel.getByText(/Paid from /)).toBeVisible();
    }
    if (before.members.length >= 2) {
      await expect(panel.getByRole("checkbox", { name: "Split this later" })).toBeVisible();
    } else {
      await expect(panel.getByRole("checkbox", { name: "Split this later" })).toHaveCount(0);
    }

    await expect(panel.getByRole("radio", { name: /Household/ })).toHaveCount(0);
    await expect(panel.getByRole("radio", { name: /Transfer/ })).toBeVisible();
    await expect(panel.getByRole("radio", { name: /Ignore/ })).toBeVisible();

    await panel.getByRole("radio", { name: /Income/ }).check();
    await expect(panel.getByRole("radio", { name: /Income/ })).toBeChecked();
    await expect(panel.getByLabel("Whose personal expense?")).toHaveCount(0);
    await expect(panel.getByLabel("Paid by")).toHaveCount(0);
    await expect(panel.getByLabel("Received by")).toHaveCount(hasAccountOwner ? 0 : 1);
    if (hasAccountOwner) {
      await expect(panel.getByText(/Received into /)).toBeVisible();
    }
  });

  test("keyboard shortcuts choose a type, select a category, and skip without saving", { tag: "@known-failure" }, async ({
    page,
  }) => {
    const before = await loadReviewData(page);
    test.skip(before.queue.length < 2, "The keyboard test needs two review rows.");

    await page.goto("/transactions/review");
    await expect(page.getByRole("heading", { name: "Transactions", exact: true })).toBeVisible();

    const activeRow = page.locator('[data-review-transaction-id][aria-current="true"]');
    const startingId = await activeRow.getAttribute("data-review-transaction-id");

    await page.getByRole("heading", { name: "This transaction" }).click();
    await page.getByRole("searchbox", { name: "Search" }).blur();
    await page.keyboard.press("1");
    await expect(page.getByRole("radio", { name: /Personal/ })).toBeChecked();
    await page.keyboard.press("2");
    await expect(page.getByRole("radio", { name: /Shared/ })).toBeChecked();
    await page.keyboard.press("4");
    await expect(page.getByRole("radio", { name: /Transfer/ })).toBeChecked();
    await page.keyboard.press("5");
    await expect(page.getByRole("radio", { name: /Ignore/ })).toBeChecked();
    await page.keyboard.press("3");
    await expect(page.getByRole("radio", { name: /Income/ })).toBeChecked();

    await page.keyboard.press("c");
    const category = page.getByRole("combobox", { name: "Category", exact: true });
    await expect(category).toBeFocused();
    await expect(category).toHaveAttribute("aria-expanded", "true");
    await category.press("ArrowDown");
    await category.press("Enter");
    await expect(category).not.toHaveValue("");

    await page.getByRole("heading", { name: "Transactions", exact: true }).click();
    await page.keyboard.press("s");
    await expect(activeRow).not.toHaveAttribute("data-review-transaction-id", startingId!);

    const after = await loadReviewData(page);
    expect(after.summary.queueCount).toBe(before.summary.queueCount);
  });

  test("radio, combobox, and shortcut-help keyboard contracts remain isolated", async ({ page }) => {
    const before = await loadReviewData(page);
    test.skip(before.queue.length < 2, "The keyboard isolation test needs two review rows.");

    await page.goto("/transactions/review");

    const activeRow = page.locator('[data-review-transaction-id][aria-current="true"]');
    const startingRowId = await activeRow.getAttribute("data-review-transaction-id");
    await page.getByRole("heading", { name: "Transactions", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search" }).blur();
    await page.keyboard.press("ArrowDown");
    await expect(activeRow).not.toHaveAttribute("data-review-transaction-id", startingRowId!);

    const personal = page.getByRole("radio", { name: /Personal/ });
    const shared = page.getByRole("radio", { name: /Shared/ });
    await personal.focus();
    await page.keyboard.press("ArrowRight");
    await expect(shared).toBeChecked();
    await expect(shared).toBeFocused();

    const category = page.getByRole("combobox", { name: "Category", exact: true });
    const originalValue = await category.inputValue();
    await category.click();
    const controlsId = await category.getAttribute("aria-controls");
    const activeDescendant = await category.getAttribute("aria-activedescendant");
    expect(controlsId).toBeTruthy();
    expect(activeDescendant).toBeTruthy();
    await expect(page.locator(`#${controlsId}`)).toHaveAttribute("role", "listbox");
    await expect(page.locator(`#${activeDescendant}`)).toHaveAttribute("role", "option");
    await category.fill("not a saved category");
    await category.press("Escape");
    await expect(category).toHaveAttribute("aria-expanded", "false");
    await expect(category).toHaveValue(originalValue);
    await category.press("Tab");
    await expect(category).not.toBeFocused();

    await page.getByRole("button", { name: /Keyboard shortcuts/ }).click();
    const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(help).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(help).toBeHidden();
  });

  test("a focused correction dual-writes the category and Undo restores the queue", async ({
    page,
  }) => {
    const before = await loadReviewData(page);
    const transaction = before.queue[0];
    const category = before.categoryCatalog[0];
    test.skip(!transaction || !category, "The seeded review queue needs a row and a category.");

    let undoBatchId: string | undefined;
    try {
      await page.goto(`/transactions/review?transactionId=${transaction.id}`);
      await expect(page.locator(`[data-review-transaction-id="${transaction.id}"]`)).toHaveAttribute(
        "aria-current",
        "true",
      );

      await page.getByRole("radio", { name: /Shared/ }).check();
      const categoryInput = page.getByRole("combobox", { name: "Category", exact: true });
      await categoryInput.click();
      await page.getByRole("option", { name: category.name, exact: true }).click();

      const saveResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/transaction-classifications")
          && response.request().method() === "POST",
      );
      await page.getByRole("button", { name: /Save and next|Save classification/ }).click();
      const saveResponse = await saveResponsePromise;
      expect(saveResponse.ok()).toBeTruthy();
      const savePayload = (await saveResponse.json()) as { undoBatchId?: string };
      undoBatchId = savePayload.undoBatchId;
      expect(undoBatchId).toBeTruthy();

      await expect(page.getByText("This transaction is already classified", { exact: false })).toBeVisible();
      await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
      await expect(page.getByText("Report month allocation", { exact: true })).toHaveCount(0);

      const classified = await page.request.get(
        `/api/imports/review?transactionId=${transaction.id}&page=1&pageSize=1`,
      );
      const classifiedPayload = (await classified.json()) as {
        focusTransaction?: { classification?: { categoryId?: string; category?: string } };
      };
      expect(classifiedPayload.focusTransaction?.classification?.categoryId).toBe(category.id);
      expect(classifiedPayload.focusTransaction?.classification?.category).toBe(category.name);

      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect(page.getByText(`Restored ${transaction.merchantRaw ?? "transaction"}.`)).toBeVisible();
      undoBatchId = undefined;

      const after = await loadReviewData(page);
      expect(after.summary.queueCount).toBe(before.summary.queueCount);
      expect(after.queue.some((item) => item.id === transaction.id)).toBeTruthy();
    } finally {
      if (undoBatchId) {
        const cleanup = await page.request.post("/api/transaction-classifications/undo", {
          data: { batchId: undoBatchId },
        });
        expect(cleanup.ok()).toBeTruthy();
      }
    }
  });

  test("Spread over months saves the category and split in one request; batch mode hides it", async ({ page }) => {
    const before = await loadReviewData(page);
    const queue = before.queue as Array<(typeof before.queue)[number] & { normalizedAmount: string | null }>;
    const transaction = queue.find((item) => item.normalizedAmount);
    test.skip(!transaction || queue.length < 2, "The spread test needs two rows and a converted amount.");

    let undoBatchId: string | undefined;
    try {
      await page.goto(`/transactions/review?transactionId=${transaction!.id}`);
      const panel = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "This transaction" }) });
      await panel.getByRole("radio", { name: /Shared/ }).check();
      const countsIn = panel.getByRole("radiogroup", { name: "Counts in" });
      await expect(countsIn.getByRole("radio", { name: "This month" })).toHaveAttribute("aria-checked", "true");
      await countsIn.getByRole("radio", { name: "Spread over months" }).click();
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
    } finally {
      if (undoBatchId) {
        await page.request.post("/api/transaction-classifications/undo", { data: { batchId: undoBatchId } });
      }
    }
  });

  test("Save and next advances within the visible queue and remains undoable", { tag: "@known-failure" }, async ({ page }) => {
    const before = await loadReviewData(page);
    const transaction = before.queue[0];
    test.skip(before.queue.length < 2 || !transaction, "Save and next needs two review rows.");

    let undoBatchId: string | undefined;
    try {
      await page.goto("/transactions/review");
      const activeRow = page.locator('[data-review-transaction-id][aria-current="true"]');
      await expect(activeRow).toHaveAttribute("data-review-transaction-id", transaction.id);

      await page.getByRole("heading", { name: "This transaction" }).click();
      await page.getByRole("searchbox", { name: "Search" }).blur();
      await page.keyboard.press("5");
      await expect(page.getByRole("radio", { name: /Ignore/ })).toBeChecked();
      const saveResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/transaction-classifications")
          && response.request().method() === "POST",
      );
      await page.getByRole("button", { name: /Save and next/ }).click();
      const saveResponse = await saveResponsePromise;
      expect(saveResponse.ok()).toBeTruthy();
      const savePayload = (await saveResponse.json()) as { undoBatchId?: string };
      undoBatchId = savePayload.undoBatchId;
      expect(undoBatchId).toBeTruthy();

      await expect(activeRow).not.toHaveAttribute("data-review-transaction-id", transaction.id);
      const classified = await loadReviewData(page);
      expect(classified.summary.queueCount).toBe(before.summary.queueCount - 1);

      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect(page.getByText(`Restored ${transaction.merchantRaw ?? "transaction"}.`)).toBeVisible();
      undoBatchId = undefined;
      const after = await loadReviewData(page);
      expect(after.summary.queueCount).toBe(before.summary.queueCount);
    } finally {
      if (undoBatchId) {
        const cleanup = await page.request.post("/api/transaction-classifications/undo", {
          data: { batchId: undoBatchId },
        });
        expect(cleanup.ok()).toBeTruthy();
      }
    }
  });
});
