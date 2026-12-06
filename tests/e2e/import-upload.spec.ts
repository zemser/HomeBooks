import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { renderFixtureDates, resolveSeedMonths } from "../../scripts/seed-local-household.mjs";

test("the upload stays busy until the preview request finishes", async ({ page }) => {
  const template = await readFile("tests/fixtures/seed/partner-card.csv", "utf8");
  const statement = renderFixtureDates(template, resolveSeedMonths()).replaceAll("2222", "3030");
  let releasePreview: () => void = () => {};
  const previewHeld = new Promise<void>((resolve) => {
    releasePreview = resolve;
  });
  await page.route("**/api/imports/preview", async (route) => {
    await previewHeld;
    await route.continue();
  });

  await page.goto("/transactions");
  const fileInput = page.getByLabel("Statement file");
  await fileInput.setInputFiles({
    name: "busy-check.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(statement),
  });

  const content = page.getByTestId("transactions-import-content");
  await expect(content.getByText("Processing file...")).toBeVisible();
  await expect(content.getByText("Reading the file…")).toBeVisible();
  await expect(fileInput).toBeDisabled();

  releasePreview();
  await expect(content.getByRole("heading", { name: "Detected statement" })).toBeVisible();
  await expect(content.getByText("busy-check.csv")).toBeVisible();
  await expect(fileInput).toBeEnabled();
});
