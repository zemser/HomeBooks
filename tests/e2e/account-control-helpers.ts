import { expect, type Page } from "@playwright/test";

export async function waitForSidebarAccountControl(page: Page) {
  const account = page.locator(".app-sidebar-footer");
  const menuButton = account.getByRole("button", { name: /, account menu$/ });
  const settingsLink = account.getByRole("link", { name: /, Settings$/ });
  const control = menuButton.or(settingsLink);

  await expect(control).toBeVisible();
  return { control, hasMenu: (await menuButton.count()) > 0 };
}

export async function openSettingsFromAccountControl(page: Page) {
  const { control, hasMenu } = await waitForSidebarAccountControl(page);
  await control.click();
  if (hasMenu) {
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  }
}
