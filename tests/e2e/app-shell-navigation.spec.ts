import { expect, test, type Page } from "@playwright/test";

import { waitForSidebarAccountControl } from "./account-control-helpers";

type WorkspaceMember = { id: string; email: string; isActive: boolean };

async function listMembers(page: Page) {
  const response = await page.request.get("/api/workspace-members");
  expect(response.ok()).toBeTruthy();
  const { members } = await response.json() as { members: WorkspaceMember[] };
  return members;
}

async function activeMemberCount(page: Page) {
  return (await listMembers(page)).filter((member) => member.isActive).length;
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
  const { control, hasMenu } = await waitForSidebarAccountControl(page);
  await expect(control).not.toHaveAttribute("aria-current", "page");
  if (hasMenu) {
    await control.click();
    await expect(page.getByRole("menuitem", { name: "Settings", exact: true })).toBeVisible();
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
  const { control } = await waitForSidebarAccountControl(page);
  await expect(control).toHaveAttribute("aria-current", "page");
  await expect(navigation.locator('[aria-current="page"]')).toHaveCount(0);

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

test("deactivating and reactivating a member updates the sidebar without a reload", async ({ page, request }) => {
  const members = await listMembers(page);
  const activeMembers = members.filter((member) => member.isActive);
  const partner = activeMembers.find((member) => member.email !== "dev@finapp.local");
  test.skip(activeMembers.length !== 2 || !partner, "Needs exactly two active members, one of them a partner.");

  const navigation = page.getByRole("navigation", { name: "Primary application" });
  const settlements = navigation.getByRole("link", { name: "Settlements", exact: true });
  const partnerRow = page.getByRole("table", { name: "Household members" })
    .getByRole("row")
    .filter({ hasText: partner!.email });

  try {
    await page.goto("/settings");
    await expect(settlements).toBeVisible();
    await page.evaluate(() => {
      (window as typeof window & { sameDocumentMarker?: boolean }).sameDocumentMarker = true;
    });

    await partnerRow.getByRole("button", { name: "Deactivate" }).click({ timeout: 10_000 });
    await expect(partnerRow.getByText("Inactive", { exact: true })).toBeVisible();
    await expect(settlements).toHaveCount(0);

    await partnerRow.getByRole("button", { name: "Reactivate" }).click({ timeout: 10_000 });
    await expect(partnerRow.getByText("Active", { exact: true })).toBeVisible();
    await expect(settlements).toBeVisible();
    expect(
      await page.evaluate(() => (window as typeof window & { sameDocumentMarker?: boolean }).sameDocumentMarker ?? false),
    ).toBe(true);
  } finally {
    const restored = await request.patch(`/api/workspace-members/${partner!.id}`, { data: { isActive: true } });
    expect(restored.ok()).toBeTruthy();
  }
});
