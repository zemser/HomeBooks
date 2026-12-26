import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext } from "@playwright/test";

async function deleteRecurringRulesByTitle(request: APIRequestContext, title: string) {
  const response = await request.get("/api/recurring?startMonth=2026-01-01&endMonth=2026-01-01");
  if (!response.ok()) {
    return;
  }

  const payload = (await response.json()) as {
    recurringEntries?: Array<{ id: string; title: string }>;
  };
  const matchingEntries = (payload.recurringEntries ?? []).filter((entry) => entry.title === title);

  for (const entry of matchingEntries) {
    await request.delete(`/api/recurring/${entry.id}`);
  }
}

test("a double-click on Save rule sends one create request and shows the pending state", async ({ page }) => {
  const ruleTitle = `Double-submit check ${randomUUID().slice(0, 8)}`;
  let createRequestCount = 0;
  let releaseCreateRequest = () => {};
  const createRequestReleased = new Promise<void>((resolve) => {
    releaseCreateRequest = resolve;
  });

  try {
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
    await dialog.getByLabel("Title").fill(ruleTitle);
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
  } finally {
    releaseCreateRequest();
    await deleteRecurringRulesByTitle(page.request, ruleTitle);
  }
});

test("other Recurring actions stay disabled while an amount change saves", async ({ page }) => {
  const ruleTitle = `Pending guard check ${randomUUID().slice(0, 8)}`;
  let releaseVersionRequest = () => {};
  const versionRequestReleased = new Promise<void>((resolve) => {
    releaseVersionRequest = resolve;
  });

  try {
    await page.goto("/recurring");
    await page.getByRole("button", { name: "Add recurring rule", exact: true }).click();
    const addDialog = page.getByRole("dialog", { name: "Add recurring rule" });
    await addDialog.getByLabel("Title").fill(ruleTitle);
    await addDialog.getByLabel("Amount", { exact: true }).fill("100.00");
    await addDialog.getByRole("button", { name: "Save rule" }).click();
    await expect(page.getByText(/^Rule saved\./)).toBeVisible();

    await page.route("**/api/recurring/*/versions", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      await versionRequestReleased;
      await route.continue();
    });

    await page.getByRole("button", { name: new RegExp(ruleTitle) }).click();
    const editDialog = page.getByRole("dialog", { name: `Edit ${ruleTitle}` });
    await editDialog.getByText("Change amount from a later month").click();
    const amountChange = editDialog.locator("details");
    await amountChange.getByLabel("Amount", { exact: true }).fill("150.00");
    await amountChange.getByRole("button", { name: "Save amount change" }).click();

    await expect(amountChange.getByRole("button", { name: "Saving..." })).toBeDisabled();
    await expect(editDialog.getByRole("button", { name: "Save rule" })).toBeDisabled();
    await expect(editDialog.getByRole("button", { name: "Delete rule" })).toBeDisabled();
    await expect(page.getByRole("dialog")).toHaveCount(1);

    releaseVersionRequest();
    await expect(editDialog.getByText(/^Amount change saved\./)).toBeVisible();
    await expect(editDialog.getByRole("button", { name: "Save rule" })).toBeEnabled();
    await expect(editDialog.getByRole("button", { name: /^Remove the amount change from/ })).toBeEnabled();

    await editDialog.getByRole("button", { name: "Delete rule" }).click();
    const confirmDialog = page.getByRole("dialog", { name: `Delete ${ruleTitle}?` });
    await confirmDialog.getByRole("button", { name: "Delete rule" }).click();
    await expect(page.getByText("Rule deleted.")).toBeVisible();
    await expect(confirmDialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: new RegExp(ruleTitle) })).toHaveCount(0);
  } finally {
    releaseVersionRequest();
    await deleteRecurringRulesByTitle(page.request, ruleTitle);
  }
});
