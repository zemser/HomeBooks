import { expect, test, type Page } from "@playwright/test";

async function addManualEntry(page: Page, title: string) {
  await page.goto("/transactions/all");
  await page.getByRole("button", { name: "Add expense or income", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add expense or income" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Amount").fill("12.34");
  const savedResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/manual-entries") && response.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: "Save and show in this month" }).click();
  const { manualEntryId } = (await (await savedResponse).json()) as { manualEntryId: string };
  await expect(dialog).toBeHidden();
  return manualEntryId;
}

test.describe("History manual entries", () => {
  test("a saved entry scrolls into view and is highlighted on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      const scrolled: Array<{ id: string | null; visible: boolean }> = [];
      (window as typeof window & { __scrolledEntries: typeof scrolled }).__scrolledEntries =
        scrolled;
      const original = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (this: HTMLElement, ...args) {
        scrolled.push({
          id: this.getAttribute("data-manual-entry-id"),
          visible: this.offsetParent !== null,
        });
        return original.apply(this, args as []);
      };
    });

    const title = `Phone scroll check ${Date.now()}`;
    const manualEntryId = await addManualEntry(page, title);
    try {
      const row = page.locator(`li[data-manual-entry-id="${manualEntryId}"]`);
      await expect(row).toContainText(title);
      await expect(row).toHaveClass(/animate-row-saved/);
      await expect(row).toBeInViewport();

      const scrolled = await page.evaluate(
        (id) =>
          (
            window as typeof window & {
              __scrolledEntries: Array<{ id: string | null; visible: boolean }>;
            }
          ).__scrolledEntries.filter((entry) => entry.id === id),
        manualEntryId,
      );
      expect(scrolled.length).toBeGreaterThan(0);
      expect(scrolled.every((entry) => entry.visible)).toBe(true);
    } finally {
      await page.request.delete(`/api/manual-entries/${manualEntryId}`);
    }
  });

  test("Enter and Space on an entry row open the editor like a click", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const title = `Keyboard open check ${Date.now()}`;
    const manualEntryId = await addManualEntry(page, title);
    try {
      const row = page.locator(`tr[data-manual-entry-id="${manualEntryId}"]`);
      for (const key of ["Enter", "Space"]) {
        await row.focus();
        await page.keyboard.press(key);
        const editor = page.getByRole("dialog", { name: "Edit expense or income" });
        await expect(editor).toBeVisible();
        await expect(editor.getByLabel("Title")).toHaveValue(title);
        await page.keyboard.press("Escape");
        await expect(editor).toBeHidden();
      }
    } finally {
      await page.request.delete(`/api/manual-entries/${manualEntryId}`);
    }
  });

  test("a half-typed draft survives browser Back while the sheet is open", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/transactions/all?month=2019-06");
    await page.getByRole("button", { name: /next month/i }).first().click();
    await expect(page).toHaveURL(/month=2019-07/);

    await page.getByRole("button", { name: "Add expense or income", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Add expense or income" });
    await dialog.getByLabel("Title").fill("Half-typed draft");
    await dialog.getByLabel("Amount").fill("7.50");

    await page.goBack();
    await expect(page).toHaveURL(/month=2019-06/);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Title")).toHaveValue("Half-typed draft");
    await expect(dialog.getByLabel("Amount")).toHaveValue("7.50");
  });
});
