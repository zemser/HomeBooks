import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

const DEV_USER_EMAIL = "dev@finapp.local";

function openFromPrimaryNav(page: Page, name: string) {
  return page
    .getByRole("navigation", { name: "Primary application" })
    .getByRole("link", { name, exact: true })
    .click();
}

async function openSettingsFromAccountControl(page: Page) {
  const account = page.locator(".app-sidebar-footer");
  const menuButton = account.getByRole("button", { name: /, account menu$/ });
  if (await menuButton.count()) {
    await menuButton.click();
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
    return;
  }
  await account.getByRole("link", { name: /, Settings$/ }).click();
}

test("accepting an invite drops every client state from the previous workspace", async ({ page }) => {
  test.skip(!process.env.TEST_DATABASE_URL, "Requires the local test database to create the inviting household.");
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  const suffix = randomUUID().slice(0, 8);
  const workspaceName = `Invite switch ${suffix}`;
  const partnerName = `Invite partner ${suffix}`;
  const partnerEmail = `invite-partner-${suffix}@example.test`;
  let joinedWorkspaceId: string | null = null;
  let partnerUserId: string | null = null;

  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/settlements");
    await expect(page.getByTestId("settlements-content")).toBeVisible();
    const previousSettings = await (await page.request.get("/api/workspace-settings")).json();
    expect(previousSettings.baseCurrency).not.toBe("EUR");

    const { rows: [partner] } = await db.query(
      "insert into users (email, display_name) values ($1, $2) returning id",
      [partnerEmail, partnerName],
    );
    partnerUserId = partner.id;
    const { rows: [workspace] } = await db.query(
      "insert into workspaces (name, base_currency) values ($1, 'EUR') returning id",
      [workspaceName],
    );
    joinedWorkspaceId = workspace.id;
    await db.query(
      "insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'owner')",
      [joinedWorkspaceId, partnerUserId],
    );
    await db.query(
      "insert into workspace_invites (workspace_id, invited_email, invited_by_user_id, role, workspace_name_snapshot, invited_by_display_name) values ($1, $2, $3, 'member', $4, $5)",
      [joinedWorkspaceId, DEV_USER_EMAIL, partnerUserId, workspaceName, partnerName],
    );

    // The accept route needs Supabase auth, so this applies the same writes as acceptWorkspaceInvite.
    await page.route("**/api/workspace-invites/*/accept", async (route) => {
      const inviteId = new URL(route.request().url()).pathname.split("/").at(-2);
      await db.query(
        "insert into workspace_members (workspace_id, user_id, role) select workspace_id, (select id from users where email = $2), role from workspace_invites where id = $1",
        [inviteId, DEV_USER_EMAIL],
      );
      await db.query(
        "update workspace_invites set status = 'accepted', accepted_by_user_id = (select id from users where email = $2), updated_at = now() where id = $1",
        [inviteId, DEV_USER_EMAIL],
      );
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: inviteId }) });
    });

    await openSettingsFromAccountControl(page);
    const inviteRow = page.getByRole("table", { name: "Invites for you" }).getByRole("row").filter({ hasText: workspaceName });
    await expect(inviteRow).toBeVisible();
    await page.evaluate(() => {
      (window as typeof window & { previousDocumentMarker?: boolean }).previousDocumentMarker = true;
    });

    await inviteRow.getByRole("button", { name: "Join" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText(workspaceName).first()).toBeVisible();
    expect(
      await page.evaluate(() => (window as typeof window & { previousDocumentMarker?: boolean }).previousDocumentMarker ?? false),
    ).toBe(false);

    await openSettingsFromAccountControl(page);
    await expect(page.getByLabel("Base currency")).toHaveValue("EUR");
    await expect(page.getByRole("table", { name: "Household members" })).toContainText(partnerName);
    await expect(page.getByRole("table", { name: "Invites for you" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add category" })).toBeEnabled();

    await openFromPrimaryNav(page, "Settlements");
    await expect(page.getByTestId("settlements-content")).toContainText("EUR");

    await page.goBack();
    await expect(page.getByLabel("Base currency")).toHaveValue("EUR");
    await page.goBack();
    await expect(page.getByText(workspaceName).first()).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId("settlements-content")).toBeVisible();
    await expect(page.getByTestId("settlements-content")).toContainText("EUR");
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    if (joinedWorkspaceId) {
      await db.query("delete from workspace_invites where workspace_id = $1", [joinedWorkspaceId]);
      await db.query("delete from workspace_members where workspace_id = $1", [joinedWorkspaceId]);
      await db.query("delete from workspaces where id = $1", [joinedWorkspaceId]);
    }
    if (partnerUserId) {
      await db.query("delete from users where id = $1", [partnerUserId]);
    }
    await db.end();
  }
});
