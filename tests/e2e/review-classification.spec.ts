import { expect, test } from "@playwright/test";

import { loadReviewData } from "./review-test-helpers";

test.describe("transaction review workflow", () => {
  test("exact merchant rules remain explicit and are restored by Undo", async ({ page }) => {
    const before = await loadReviewData(page);
    const transaction = before.queue.find((item) => item.merchantRaw?.trim());
    const category = before.categoryCatalog[0];
    test.skip(!transaction || !category, "The rule test needs a merchant and category.");

    let undoBatchId: string | undefined;
    try {
      await page.goto(`/transactions/review?transactionId=${transaction!.id}`);
      const sharedRadio = page.getByRole("radio", { name: /Shared/ });
      await sharedRadio.check();
      await expect(sharedRadio).toBeChecked();
      const categoryInput = page.getByRole("combobox", { name: "Category", exact: true });
      await categoryInput.click();
      await page.getByRole("option", { name: category!.name, exact: true }).click();
      await page.getByRole("checkbox", { name: /Automatically classify/ }).check();
      await expect(page.getByText(/exact-match rule/)).toBeVisible();

      const saveResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/transaction-classifications")
          && response.request().method() === "POST",
      );
      await page.getByRole("button", { name: /Save and next|Save classification/ }).click();
      const saveResponse = await saveResponsePromise;
      expect(saveResponse.ok()).toBeTruthy();
      const savePayload = (await saveResponse.json()) as { undoBatchId?: string };
      undoBatchId = savePayload.undoBatchId;
      expect(undoBatchId).toBeTruthy();
      await expect(page.getByText(/Classification and rule saved/)).toBeVisible();

      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect(page.getByText(`Restored ${transaction!.merchantRaw}.`)).toBeVisible();
      undoBatchId = undefined;
      const after = await loadReviewData(page);
      expect(after.summary.queueCount).toBe(before.summary.queueCount);
    } finally {
      if (undoBatchId) {
        const cleanup = await page.request.post("/api/transaction-classifications/undo", {
          data: { batchId: undoBatchId },
        });
        expect(cleanup.ok()).toBeTruthy();
      }
    }
  });

  test("one review decision can include matching waiting transactions", async ({ page }) => {
    const before = await loadReviewData(page);
    const category = before.categoryCatalog[0];
    const merchantCounts = new Map<string, number>();
    for (const item of before.queue) {
      const merchant = item.merchantRaw?.trim().toLocaleLowerCase();
      if (merchant) merchantCounts.set(merchant, (merchantCounts.get(merchant) ?? 0) + 1);
    }
    const transaction = before.queue.find((item) => {
      const merchant = item.merchantRaw?.trim().toLocaleLowerCase();
      return merchant && (merchantCounts.get(merchant) ?? 0) > 1;
    });
    test.skip(!transaction || !category, "The matching-merchant test needs repeated queue rows.");

    let undoBatchId: string | undefined;
    try {
      await page.goto(`/transactions/review?transactionId=${transaction!.id}`);
      await page.getByRole("radio", { name: /Shared/ }).check();
      const categoryInput = page.getByRole("combobox", { name: "Category", exact: true });
      await categoryInput.click();
      await page.getByRole("option", { name: category!.name, exact: true }).click();
      const applyToSimilar = page.getByRole("checkbox", { name: /Also apply to/ });
      await applyToSimilar.check();
      await expect(applyToSimilar).toBeChecked();

      const saveResponsePromise = page.waitForResponse(
        (response) =>
          response.url().endsWith("/api/transaction-classifications")
          && response.request().method() === "POST",
      );
      const saveButton = page.getByRole("button", { name: /Save and next|Save classification/ });
      await expect(saveButton).toBeEnabled();
      await saveButton.click();
      const saveResponse = await saveResponsePromise;
      expect(saveResponse.ok()).toBeTruthy();
      const payload = (await saveResponse.json()) as { undoBatchId?: string; updatedCount?: number };
      undoBatchId = payload.undoBatchId;
      expect(payload.updatedCount).toBeGreaterThan(1);
      await expect(page.getByText(new RegExp(`across ${payload.updatedCount} transactions`))).toBeVisible();

      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect(page.getByText(`Restored ${payload.updatedCount} transactions.`)).toBeVisible();
      undoBatchId = undefined;
    } finally {
      if (undoBatchId) {
        const cleanup = await page.request.post("/api/transaction-classifications/undo", {
          data: { batchId: undoBatchId },
        });
        expect(cleanup.ok()).toBeTruthy();
      }
    }
  });

  test("classification APIs reject categories and members outside the workspace", async ({ page }) => {
    const before = await loadReviewData(page);
    const transaction = before.queue[0];
    test.skip(!transaction, "The validation test needs a review row.");

    const invalidCategory = await page.request.post("/api/transaction-classifications", {
      data: {
        transactionId: transaction!.id,
        classificationType: "shared",
        categoryId: "00000000-0000-4000-8000-000000000001",
      },
    });
    expect(invalidCategory.status()).toBe(400);

    const invalidMember = await page.request.post("/api/transaction-classifications", {
      data: {
        transactionId: transaction!.id,
        classificationType: "personal",
        personalOwnerMemberId: "00000000-0000-4000-8000-000000000002",
      },
    });
    expect(invalidMember.status()).toBe(400);

    const invalidBulkCategory = await page.request.post("/api/transaction-classifications/bulk", {
      data: {
        transactionIds: [transaction!.id],
        classificationType: "shared",
        categoryId: "00000000-0000-4000-8000-000000000001",
      },
    });
    expect(invalidBulkCategory.status()).toBe(400);

    const invalidBulkMember = await page.request.post("/api/transaction-classifications/bulk", {
      data: {
        transactionIds: [transaction!.id],
        classificationType: "personal",
        personalOwnerMemberId: "00000000-0000-4000-8000-000000000002",
      },
    });
    expect(invalidBulkMember.status()).toBe(400);

    const after = await loadReviewData(page);
    expect(after.summary.queueCount).toBe(before.summary.queueCount);
    expect(after.queue.some((item) => item.id === transaction!.id)).toBeTruthy();
  });

  test("shared classifications preserve the selected payer for settlement workflows", async ({
    page,
  }) => {
    const before = await loadReviewData(page);
    const transaction = before.queue[0];
    const member = before.members[0];
    test.skip(!transaction || !member, "The shared test needs a review row and workspace member.");

    let undoBatchId: string | undefined;
    try {
      const response = await page.request.post("/api/transaction-classifications", {
        data: {
          transactionId: transaction!.id,
          classificationType: "shared",
          paidByMemberId: member!.id,
        },
      });
      expect(response.ok()).toBeTruthy();
      const payload = (await response.json()) as { undoBatchId?: string };
      undoBatchId = payload.undoBatchId;

      const focusedResponse = await page.request.get(
        `/api/imports/review?transactionId=${transaction!.id}&page=1&pageSize=1`,
      );
      const focused = (await focusedResponse.json()) as {
        focusTransaction?: { classification?: { paidByMemberId?: string; classificationType?: string } };
      };
      expect(focused.focusTransaction?.classification?.classificationType).toBe("shared");
      expect(focused.focusTransaction?.classification?.paidByMemberId).toBe(
        transaction!.accountOwnerMemberId ?? member!.id,
      );
    } finally {
      if (undoBatchId) {
        const cleanup = await page.request.post("/api/transaction-classifications/undo", {
          data: { batchId: undoBatchId },
        });
        expect(cleanup.ok()).toBeTruthy();
      }
    }
  });

  test("personal owner and payer can differ without changing spending scope", async ({ page }) => {
    const before = await loadReviewData(page);
    const transaction = before.queue[0];
    const accountOwnerId = transaction?.accountOwnerMemberId;
    const owner = before.members.find((member) => member.id !== accountOwnerId) ?? before.members[0];
    test.skip(!transaction || !owner, "The personal attribution test needs a review row and member.");

    let undoBatchId: string | undefined;
    try {
      const response = await page.request.post("/api/transaction-classifications", {
        data: {
          transactionId: transaction!.id,
          classificationType: "personal",
          personalOwnerMemberId: owner!.id,
          paidByMemberId: before.members[0]?.id,
        },
      });
      expect(response.ok()).toBeTruthy();
      const payload = (await response.json()) as { undoBatchId?: string };
      undoBatchId = payload.undoBatchId;

      const focusedResponse = await page.request.get(
        `/api/imports/review?transactionId=${transaction!.id}&page=1&pageSize=1`,
      );
      const focused = (await focusedResponse.json()) as {
        focusTransaction?: {
          classification?: {
            classificationType?: string;
            personalOwnerMemberId?: string;
            paidByMemberId?: string;
          };
        };
      };
      expect(focused.focusTransaction?.classification?.classificationType).toBe("personal");
      expect(focused.focusTransaction?.classification?.personalOwnerMemberId).toBe(owner!.id);
      expect(focused.focusTransaction?.classification?.paidByMemberId).toBe(
        accountOwnerId ?? before.members[0]?.id,
      );
    } finally {
      if (undoBatchId) {
        const cleanup = await page.request.post("/api/transaction-classifications/undo", {
          data: { batchId: undoBatchId },
        });
        expect(cleanup.ok()).toBeTruthy();
      }
    }
  });
});
