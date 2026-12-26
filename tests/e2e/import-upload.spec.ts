import { readFile } from "node:fs/promises";

import { expect, test, type Page, type Request, type Route } from "@playwright/test";

import { renderFixtureDates, resolveSeedMonths } from "../../scripts/seed-local-household.mjs";

const SAVE_BUTTON_NAME = /^(Import \d+ new transactions?|Choose who this account belongs to|Importing…)$/;

async function renderStatement(cardNumber: string) {
  const template = await readFile("tests/fixtures/seed/partner-card.csv", "utf8");
  return renderFixtureDates(template, resolveSeedMonths()).replaceAll("2222", cardNumber);
}

async function chooseStatement(page: Page, name: string, statement: string) {
  const content = page.getByTestId("transactions-import-content");
  let previewRequested = false;
  const notePreviewRequest = (request: Request) => {
    if (request.method() === "POST" && request.url().includes("/api/imports/preview")) previewRequested = true;
  };
  page.on("request", notePreviewRequest);
  try {
    // Before hydration the upload is dropped silently, so choose again only while no preview request has gone out.
    await expect(async () => {
      if (!previewRequested) {
        await page.getByLabel("Statement file").setInputFiles({
          name,
          mimeType: "text/csv",
          buffer: Buffer.from(statement),
        });
      }
      await expect(content.getByText(name).or(content.getByText("Processing file..."))).toBeVisible({ timeout: 1_000 });
    }).toPass();
  } finally {
    page.off("request", notePreviewRequest);
  }
}

async function holdRequests(page: Page, urlPattern: string, method = "POST") {
  const heldRoutes: Route[] = [];
  const routeReady: Array<() => void> = [];
  await page.route(urlPattern, async (route) => {
    if (route.request().method() !== method) return route.continue();
    heldRoutes.push(route);
    routeReady.shift()?.();
  });
  return async function nextHeldRequest() {
    if (heldRoutes.length === 0) await new Promise<void>((resolve) => routeReady.push(resolve));
    return heldRoutes.shift() as Route;
  };
}

async function previewStatement(page: Page, name: string, statement: string) {
  await chooseStatement(page, name, statement);
  const content = page.getByTestId("transactions-import-content");
  await expect(content.getByRole("heading", { name: "Detected statement" })).toBeVisible();
  await expect(content.getByText(name)).toBeVisible();
  return content;
}

test("the upload stays busy until the preview request finishes", async ({ page }) => {
  const statement = await renderStatement("3030");
  const nextPreview = await holdRequests(page, "**/api/imports/preview");

  await page.goto("/transactions");
  const fileInput = page.getByLabel("Statement file");
  await chooseStatement(page, "busy-check.csv", statement);

  const content = page.getByTestId("transactions-import-content");
  const preview = await nextPreview();
  await expect(content.getByText("Processing file...")).toBeVisible();
  await expect(content.getByText("Reading the file…")).toBeVisible();
  await expect(fileInput).toBeDisabled();

  await preview.continue();
  await expect(content.getByRole("heading", { name: "Detected statement" })).toBeVisible();
  await expect(content.getByText("busy-check.csv")).toBeVisible();
  await expect(fileInput).toBeEnabled();
});

test("choosing another file clears the previous preview at once", async ({ page }) => {
  const statement = await renderStatement("3131");
  await page.goto("/transactions");
  const content = await previewStatement(page, "first-file.csv", statement);
  await expect(content.getByRole("button", { name: SAVE_BUTTON_NAME })).toBeVisible();

  const nextPreview = await holdRequests(page, "**/api/imports/preview");
  await chooseStatement(page, "second-file.csv", statement);
  const preview = await nextPreview();
  await expect(content.getByRole("button", { name: SAVE_BUTTON_NAME })).toHaveCount(0);
  await expect(content.getByRole("heading", { name: "Detected statement" })).toHaveCount(0);

  await preview.continue();
  await expect(content.getByText("second-file.csv")).toBeVisible();
  await expect(content.getByRole("button", { name: SAVE_BUTTON_NAME })).toBeVisible();
});

test("the upload is disabled while a statement is saving", async ({ page }) => {
  const statement = await renderStatement("3232");
  await page.goto("/transactions");
  const content = await previewStatement(page, "saving-check.csv", statement);
  await content.getByLabel("This account belongs to").selectOption("joint");

  const nextSave = await holdRequests(page, "**/api/imports");
  await content.getByRole("button", { name: SAVE_BUTTON_NAME }).click();
  const save = await nextSave();
  await expect(content.getByRole("button", { name: "Importing…" })).toBeVisible();
  await expect(page.getByLabel("Statement file")).toBeDisabled();

  await save.abort();
  await expect(content.getByText("Could not save this import right now. Please try again.")).toBeVisible();
  await expect(page.getByLabel("Statement file")).toBeEnabled();
});

test("a review_required save refreshes the preview and keeps the owner", async ({ page }) => {
  const statement = await renderStatement("3333");
  await page.goto("/transactions");
  const content = await previewStatement(page, "refresh-check.csv", statement);
  await content.getByLabel("This account belongs to").selectOption("joint");

  await page.route("**/api/imports", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 409, json: { status: "review_required", error: "Rows changed" } })
      : route.continue(),
  );
  const nextPreview = await holdRequests(page, "**/api/imports/preview");
  await content.getByRole("button", { name: SAVE_BUTTON_NAME }).click();
  const refresh = await nextPreview();
  await expect(content.getByText("Processing file...")).toBeVisible();
  await expect(content.getByRole("heading", { name: "Detected statement" })).toHaveCount(0);

  await refresh.continue();
  await expect(content.getByRole("heading", { name: "Detected statement" })).toBeVisible();
  await expect(content.getByText("The saved purchases changed. Review the refreshed matches before saving.")).toBeVisible();
  await expect(content.getByLabel("This account belongs to")).toHaveValue("joint");
});

test("a failed refresh after review_required shows the preview error and allows choosing the file again", async ({ page }) => {
  const statement = await renderStatement("3434");
  await page.goto("/transactions");
  const content = await previewStatement(page, "refresh-failure.csv", statement);
  await content.getByLabel("This account belongs to").selectOption("joint");

  await page.route("**/api/imports", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 409, json: { status: "review_required", error: "Rows changed" } })
      : route.continue(),
  );
  const nextPreview = await holdRequests(page, "**/api/imports/preview");
  await content.getByRole("button", { name: SAVE_BUTTON_NAME }).click();
  await (await nextPreview()).abort();

  await expect(content.getByText("Could not preview this file right now. Please try again.")).toBeVisible();
  await expect(content.getByText("The saved purchases changed. Review the refreshed matches before saving.")).toHaveCount(0);
  await expect(content.getByRole("heading", { name: "Detected statement" })).toHaveCount(0);

  const fileInput = page.getByLabel("Statement file");
  await expect.poll(() => fileInput.evaluate((input: HTMLInputElement) => input.files?.length ?? 0)).toBe(0);
  await expect(content.getByText("refresh-failure.csv")).toBeVisible();
  await fileInput.setInputFiles({ name: "refresh-failure.csv", mimeType: "text/csv", buffer: Buffer.from(statement) });
  await (await nextPreview()).continue();
  await expect(content.getByRole("heading", { name: "Detected statement" })).toBeVisible();
  await expect(content.getByText("Could not preview this file right now. Please try again.")).toHaveCount(0);
});
