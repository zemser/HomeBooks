import { expect, test } from "@playwright/test";

const CREATED_CATEGORY_ID = "00000000-0000-4000-8000-0000000000c1";

test.describe("review category picker", () => {
  test("creating a category selects the saved name and id the server returns", async ({ page }) => {
    const createdName = `Slice 4b ${Date.now()}`;
    const typedName = createdName.toLowerCase();
    let createRequestBody: { name?: string } | null = null;
    let classificationBody: { category?: string; categoryId?: string } | null = null;

    await page.route("**/api/workspace-categories", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      createRequestBody = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ id: CREATED_CATEGORY_ID, name: createdName }),
      });
    });
    await page.route("**/api/transaction-classifications", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      classificationBody = route.request().postDataJSON();
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ error: "Stopped by the created category check." }),
      });
    });

    await page.goto("/transactions/review");
    await expect(page.getByRole("heading", { name: "This transaction" })).toBeAttached();
    await page.getByRole("radio", { name: /Shared/ }).check();

    const category = page.getByRole("combobox", { name: "Category", exact: true });
    await category.fill(typedName);
    await page.getByRole("button", { name: new RegExp(`Create .*${typedName}`) }).click();

    await expect(category).toHaveValue(createdName);
    await expect(category).toHaveAttribute("aria-expanded", "false");
    expect(createRequestBody).toEqual({ name: typedName });

    await page.getByRole("button", { name: /Save and next|Save classification/ }).click();
    await expect.poll(() => classificationBody).not.toBeNull();
    expect(classificationBody!.categoryId).toBe(CREATED_CATEGORY_ID);
    expect(classificationBody!.category).toBe(createdName);
  });

  test("the c shortcut opens the picker for the marked rows in a batch", async ({ page }) => {
    await page.goto("/transactions/review");
    const rows = page.locator("[data-review-transaction-id]");
    test.skip((await rows.count()) < 2, "The batch shortcut test needs two review rows.");

    await rows.nth(0).getByRole("checkbox").check();
    await rows.nth(1).getByRole("checkbox").check();
    const panel = page.locator(".review-detail");
    await expect(panel.getByRole("heading", { name: /2 transactions/ })).toBeVisible();

    await page.getByRole("heading", { name: /2 transactions/ }).click();
    await page.keyboard.press("c");
    const category = panel.getByRole("combobox", { name: "Category", exact: true });
    await expect(category).toBeFocused();
    await expect(category).toHaveAttribute("aria-expanded", "true");
  });
});

test.describe("review category picker on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the c shortcut scrolls to the picker and keeps it open", async ({ page }) => {
    await page.goto("/transactions/review");
    const title = page.getByTestId("transactions-shell").getByRole("heading", { name: "Transactions", exact: true });
    const category = page.locator(".review-detail").getByRole("combobox", { name: "Category", exact: true });
    await expect(async () => {
      await title.click();
      await page.keyboard.press("c");
      await expect(category).toBeFocused({ timeout: 1_000 });
    }).toPass();

    await expect(category).toHaveAttribute("aria-expanded", "true");
    await expect(category).toBeInViewport();
  });
});
