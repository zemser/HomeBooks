import { expect, test } from "@playwright/test";

test("a double-click on Save rule sends one create request and shows the pending state", async ({ page }) => {
  let createRequestCount = 0;
  let releaseCreateRequest = () => {};
  const createRequestReleased = new Promise<void>((resolve) => {
    releaseCreateRequest = resolve;
  });
  await page.route("**/api/recurring", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    createRequestCount += 1;
    await createRequestReleased;
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ error: "Stopped by the double-submit check." }),
    });
  });

  await page.goto("/recurring");
  await page.getByRole("button", { name: "Add recurring rule", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add recurring rule" });
  await dialog.getByLabel("Title").fill("Double-submit check");
  await dialog.getByLabel("Amount", { exact: true }).fill("1.00");
  await dialog.getByRole("button", { name: "Save rule" }).dblclick();

  const pendingSaveButton = dialog.getByRole("button", { name: "Saving..." });
  await expect(pendingSaveButton).toBeDisabled();
  await expect(pendingSaveButton).toHaveAttribute("aria-busy", "true");
  await expect.poll(() => createRequestCount).toBe(1);

  releaseCreateRequest();
  await expect(dialog.getByRole("alert")).toContainText("Stopped by the double-submit check.");
  await expect(dialog.getByRole("button", { name: "Save rule" })).toBeEnabled();
  expect(createRequestCount).toBe(1);
});
