import { expect, test } from "@playwright/test";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

test("manual-entry categories use stable catalog IDs", async ({ page }) => {
  let savedBody: { categoryId?: string | null; category?: string } | null = null;
  await page.route("**/api/manual-entries", async (route) => {
    savedBody = route.request().postDataJSON();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ error: "Stopped by the catalog ID check." }),
    });
  });

  await page.goto("/transactions/all");
  await page.getByRole("button", { name: "Add expense or income", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add expense or income" });
  await dialog.getByLabel("Title").fill("Catalog ID check");
  await dialog.getByLabel("Amount").fill("1.00");
  await dialog.getByRole("combobox", { name: "Category" }).click();
  const catalogOptions = page.getByRole("listbox").getByRole("option");
  await expect(catalogOptions.nth(1)).toBeVisible();
  const chosenName = (await catalogOptions.nth(1).innerText()).trim();
  await catalogOptions.nth(1).click();
  await dialog.getByRole("button", { name: "Save and show in this month" }).click();

  await expect(dialog.getByRole("alert")).toContainText("Stopped by the catalog ID check.");
  expect(savedBody).not.toBeNull();
  expect(savedBody!.categoryId).toMatch(UUID_PATTERN);
  expect(savedBody!.category).toBe(chosenName);
});

test("recurring categories use stable catalog IDs", async ({ page }) => {
  let savedBody: { categoryId?: string | null; category?: string } | null = null;
  await page.route("**/api/recurring", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    savedBody = route.request().postDataJSON();
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ error: "Stopped by the catalog ID check." }),
    });
  });

  await page.goto("/recurring");
  await page.getByRole("button", { name: "Add recurring rule", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add recurring rule" });
  await dialog.getByLabel("Title").fill("Catalog ID check");
  await dialog.getByRole("spinbutton", { name: "Amount" }).fill("1.00");
  await dialog.getByRole("combobox", { name: "Category" }).click();
  const firstCatalogCategory = page
    .getByRole("listbox")
    .getByRole("option")
    .filter({ hasNotText: /^Uncategorized$/ })
    .first();
  await expect(firstCatalogCategory).toBeVisible();
  const chosenName = (await firstCatalogCategory.innerText()).trim();
  await firstCatalogCategory.click();
  await dialog.getByRole("button", { name: "Save rule" }).click();

  await expect(dialog.getByRole("alert")).toContainText("Stopped by the catalog ID check.");
  expect(savedBody).not.toBeNull();
  expect(savedBody!.categoryId).toMatch(UUID_PATTERN);
  expect(savedBody!.category).toBe(chosenName);
});
