import { expect, test, type Page } from "@playwright/test";

const viewports = [
  { name: "desktop", width: 1280, height: 900 },
  { name: "phone", width: 390, height: 844 },
] as const;

const menuItemNames = [
  "Import bank statement",
  "Update investment snapshot",
  "Add manual entry",
] as const;

function globalAddMenu(page: Page) {
  return page.getByRole("menu", { name: /^Add (\/ Import|or import)$/ });
}

function visibleTrigger(page: Page) {
  return page.getByTestId("global-add-trigger").filter({ visible: true });
}

async function openGlobalAddMenu(page: Page) {
  await expect(page.getByTestId("app-shell")).toBeVisible();
  const trigger = visibleTrigger(page);
  await expect(trigger).toHaveCount(1);
  await trigger.click();
  const menu = globalAddMenu(page);
  await expect(menu).toBeVisible();
  return menu;
}

async function chooseMenuItem(page: Page, name: (typeof menuItemNames)[number]) {
  const menu = await openGlobalAddMenu(page);
  await menu.getByRole("menuitem", { name, exact: true }).click();
}

for (const viewport of viewports) {
  test.describe(`global Add / Import on ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("the trigger opens a menu with the three ways data enters HomeBooks", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByTestId("app-shell")).toBeVisible();
      const trigger = visibleTrigger(page);
      await expect(trigger).toHaveCount(1);
      await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
      await expect(trigger).toHaveAccessibleName(/Add \/ Import|Add or import/);
      if (viewport.name === "phone") {
        const box = await trigger.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(40);
        expect(box?.height).toBeGreaterThanOrEqual(40);
      }

      await trigger.click();
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      const menu = globalAddMenu(page);
      await expect(menu.getByRole("menuitem")).toHaveText([...menuItemNames]);

      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    test("Import bank statement reaches the statement upload", async ({ page }) => {
      await page.goto("/reports");
      await chooseMenuItem(page, "Import bank statement");
      await page.waitForURL((url) => url.pathname === "/transactions");
      await expect(page.getByTestId("transactions-import-content")).toBeVisible();
      await expect(page.getByLabel("Statement file")).toBeAttached();
    });

    test("Update investment snapshot opens the update sheet and drops the param", async ({ page }) => {
      await page.goto("/");
      await chooseMenuItem(page, "Update investment snapshot");
      await page.waitForURL((url) => url.pathname === "/investments");

      const dialog = page.getByRole("dialog", { name: "Add an export" });
      await expect(dialog).toBeVisible();
      await expect.poll(() => new URL(page.url()).searchParams.has("update")).toBe(false);

      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(dialog).toBeHidden();
      await expect(
        page.getByTestId("investments-shell").getByRole("heading", { level: 1 }),
      ).toBeFocused();
    });

    test("Update investment snapshot on Investments keeps the view and adds no Back step", async ({ page }) => {
      await page.goto("/reports");
      await expect(page.getByTestId("reports-content")).toBeVisible();
      await page.goto("/investments?view=accounts");
      await expect(page.getByTestId("investments-content")).toBeVisible();
      await chooseMenuItem(page, "Update investment snapshot");

      const dialog = page.getByRole("dialog", { name: "Add an export" });
      await expect(dialog).toBeVisible();
      await expect.poll(() => new URL(page.url()).search).toBe("?view=accounts");
      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("tab", { name: /Accounts/, selected: true })).toBeVisible();

      await page.goBack();
      await page.waitForURL((url) => url.pathname === "/reports");
    });

    test("Add manual entry on History keeps the filters and adds no Back step", async ({ page }) => {
      await page.goto("/reports");
      await expect(page.getByTestId("reports-content")).toBeVisible();
      await page.goto("/transactions/all?reviewStatus=reviewed&q=global-add");
      await expect(page.getByTestId("transactions-all-content")).toBeVisible();
      await expect.poll(() => new URL(page.url()).searchParams.get("month")).not.toBeNull();
      const historyQuery = new URL(page.url()).search;

      await chooseMenuItem(page, "Add manual entry");
      const dialog = page.getByRole("dialog", { name: "Add expense or income" });
      await expect(dialog).toBeVisible();
      await expect.poll(() => new URL(page.url()).search).toBe(historyQuery);
      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByLabel("Search", { exact: true })).toHaveValue("global-add");

      await page.goBack();
      await page.waitForURL((url) => url.pathname === "/reports");
    });

    test("Add manual entry opens the manual entry sheet and closing leaves no add param", async ({ page }) => {
      await page.goto("/");
      await chooseMenuItem(page, "Add manual entry");
      await page.waitForURL((url) => url.pathname === "/transactions/all");

      const dialog = page.getByRole("dialog", { name: "Add expense or income" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByLabel("Title")).toHaveValue("");

      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(dialog).toBeHidden();
      await expect.poll(() => {
        const url = new URL(page.url());
        return `${url.pathname}:${url.searchParams.has("add")}`;
      }).toBe("/transactions/all:false");
      await expect(
        page.getByTestId("transactions-shell").getByRole("heading", { level: 1 }),
      ).toBeFocused();
    });

    test("the menu works by keyboard only", async ({ page }) => {
      await page.goto("/reports");
      await expect(page.getByTestId("reports-content")).toBeVisible();
      const trigger = visibleTrigger(page);

      for (let presses = 0; presses < 12; presses += 1) {
        if (await trigger.evaluate((element) => element === document.activeElement)) break;
        await page.keyboard.press("Tab");
      }
      await expect(trigger).toBeFocused();

      await page.keyboard.press("Enter");
      const menu = globalAddMenu(page);
      await expect(menu).toBeVisible();
      await page.keyboard.press("ArrowDown");
      await expect(
        menu.getByRole("menuitem", { name: "Update investment snapshot", exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Enter");

      await page.waitForURL((url) => url.pathname === "/investments");
      await expect(page.getByRole("dialog", { name: "Add an export" })).toBeVisible();
    });
  });
}
