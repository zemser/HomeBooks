import { expect, test, type Page } from "@playwright/test";

async function activeMemberCount(page: Page) {
  const response = await page.request.get("/api/workspace-members");
  expect(response.ok()).toBeTruthy();
  const { members } = await response.json() as { members: Array<{ isActive: boolean }> };
  return members.filter((member) => member.isActive).length;
}

test("desktop navigation groups destinations into Overview, Wealth, and Household", async ({ page }) => {
  const isMultiMember = (await activeMemberCount(page)) >= 2;
  await page.goto("/");
  const navigation = page.getByRole("navigation", { name: "Primary application" });

  await expect(navigation.getByText("Overview", { exact: true })).toBeVisible();
  await expect(navigation.getByText("Wealth", { exact: true })).toBeVisible();
  await expect(navigation.getByText("Household", { exact: true })).toBeVisible();
  await expect(navigation.getByText("Manage", { exact: true })).toHaveCount(0);
  await expect(navigation.getByRole("link")).toHaveCount(isMultiMember ? 6 : 5);
  await expect(navigation.getByRole("link", { name: "Home", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(navigation.getByRole("link", { name: /Transactions/ })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Reports", exact: true })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Recurring", exact: true })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Settlements", exact: true }))
    .toHaveCount(isMultiMember ? 1 : 0);
  await expect(navigation.getByRole("link", { name: /Investments.*Beta/ })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
  const account = page.locator(".app-sidebar-footer");
  const menuButton = account.getByRole("button", { name: /, account menu$/ });
  if (await menuButton.count()) {
    await menuButton.click();
    await expect(page.getByRole("menuitem", { name: "Settings", exact: true })).toBeVisible();
  } else {
    await expect(account.getByRole("link", { name: /, Settings$/ })).toBeVisible();
  }
  await expect(page.getByTestId("home-shell").getByRole("link", { name: "Settings", exact: true })).toHaveCount(0);
  await expect(navigation.getByRole("link", { name: "Imports", exact: true })).toHaveCount(0);
  await expect(navigation.getByRole("link", { name: "Review", exact: true })).toHaveCount(0);
  await expect(navigation.getByRole("link", { name: "Expenses", exact: true })).toHaveCount(0);
});

test("desktop Settings and solo Settlements leave no sidebar item current", async ({ page }) => {
  const isMultiMember = (await activeMemberCount(page)) >= 2;
  const navigation = page.getByRole("navigation", { name: "Primary application" });

  await page.goto("/settings");
  await expect(page.getByTestId("settings-shell")).toBeVisible();
  await expect(navigation.locator('[aria-current="page"]')).toHaveCount(0);
  const accountSettingsLink = page.locator(".app-sidebar-footer").getByRole("link", { name: /, Settings$/ });
  if (await accountSettingsLink.count()) {
    await expect(accountSettingsLink).toHaveAttribute("aria-current", "page");
  }

  await page.goto("/settlements");
  await expect(page.getByTestId("settlements-shell")).toBeVisible();
  const settlements = navigation.getByRole("link", { name: "Settlements", exact: true });
  if (isMultiMember) {
    await expect(settlements).toHaveAttribute("aria-current", "page");
  } else {
    await expect(settlements).toHaveCount(0);
    await expect(navigation.locator('[aria-current="page"]')).toHaveCount(0);
  }
});
