import { expect, test } from "@playwright/test";

import { readReviewBoardMetrics } from "./review-test-helpers";

test.describe("responsive review workflow", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("mobile review does not overflow the viewport", async ({ page }) => {
    await page.goto("/transactions/review");
    await expect(page.getByRole("heading", { name: "This transaction" })).toBeVisible();

    const dimensions = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
  });
});


test.describe("review board scroll lock", () => {
  test.use({ viewport: { width: 1440, height: 1100 } });

  test("desktop review scrolls the queue inside the board", async ({ page }) => {
    await page.goto("/transactions/review");
    await expect(page.getByRole("heading", { name: "This transaction" })).toBeVisible();
    await expect.poll(() => readReviewBoardMetrics(page).then((metrics) => metrics?.locked)).toBe(true);

    const metrics = await readReviewBoardMetrics(page);
    expect(metrics).toBeTruthy();
    expect(metrics!.shellOverflow).toBe("visible");
    expect(metrics!.scrollportOverflowX).toBe("hidden");
    expect(metrics!.documentOverflow).toBeLessThanOrEqual(1);
    expect(metrics!.scrollportScrollTop).toBe(0);
    expect(metrics!.columnCount).toBe(2);
    expect(metrics!.detailPosition).toBe("static");
    expect(metrics!.wrapScrolls).toBe(true);
    if (metrics!.paginationTop != null) {
      expect(metrics!.paginationTop).toBeLessThanOrEqual(metrics!.viewportHeight);
    }

    const moved = await page.evaluate(() => {
      const wrap = document.querySelector(".review-table-wrap");
      const scrollport = document.querySelector(".app-main-scroll");
      if (!(wrap instanceof HTMLElement) || !(scrollport instanceof HTMLElement)) return null;
      wrap.scrollTop = Math.min(120, wrap.scrollHeight);
      return {
        wrapTop: wrap.scrollTop,
        scrollportTop: scrollport.scrollTop,
        windowY: window.scrollY,
      };
    });
    expect(moved?.wrapTop).toBeGreaterThan(0);
    expect(moved?.scrollportTop).toBe(0);
    expect(moved?.windowY).toBe(0);
  });

  test("pagination stays on screen while the queue scrolls inside the board", async ({ page }) => {
    await page.goto("/transactions/review?pageSize=20");
    const pagination = page.getByRole("navigation", { name: "Review queue pages" });
    await expect(pagination).toBeVisible();
    await expect.poll(() => readReviewBoardMetrics(page).then((metrics) => metrics?.locked)).toBe(true);

    const metrics = await readReviewBoardMetrics(page);
    expect(metrics!.paginationTop).not.toBeNull();
    expect(metrics!.paginationTop!).toBeLessThanOrEqual(metrics!.viewportHeight);
    expect(metrics!.documentOverflow).toBeLessThanOrEqual(1);
    await expect(pagination).toBeInViewport({ ratio: 1 });
  });
});

test.describe("review board above the tab bar", () => {
  test.use({ viewport: { width: 1000, height: 1400 } });

  test("keeps two columns and clears the tab bar", async ({ page }) => {
    await page.goto("/transactions/review");
    await expect(page.getByRole("heading", { name: "This transaction" })).toBeVisible();
    await expect.poll(() => readReviewBoardMetrics(page).then((metrics) => metrics?.locked)).toBe(true);

    const metrics = await readReviewBoardMetrics(page);
    expect(metrics?.columnCount).toBe(2);
    expect(metrics?.shellOverflow).toBe("visible");
    expect(metrics?.scrollportOverflowX).toBe("hidden");
    expect(metrics?.navTop).not.toBeNull();
    expect(metrics!.boardBottom).toBeLessThanOrEqual(metrics!.navTop! + 1);
    await expect(page.getByRole("button", { name: "Classify selected", exact: true })).toHaveCount(0);
  });
});

test.describe("review board short window", () => {
  // Leaves under 18rem for the board, the least use-review-board-lock.ts locks at.
  test.use({ viewport: { width: 1280, height: 400 } });

  test("falls back to page scroll", async ({ page }) => {
    await page.goto("/transactions/review");
    await expect(page.getByRole("heading", { name: "This transaction" })).toBeVisible();

    const metrics = await readReviewBoardMetrics(page);
    expect(metrics?.locked).toBe(false);
    expect(metrics?.detailPosition).toBe("sticky");
    expect(metrics?.shellOverflow).toBe("visible");
    expect(metrics?.scrollportOverflowX).toBe("hidden");
  });
});
