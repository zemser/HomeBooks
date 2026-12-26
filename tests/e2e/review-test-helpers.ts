import { expect, type Page } from "@playwright/test";

export type ReviewResponse = {
  queue: Array<{
    id: string;
    merchantRaw: string | null;
    accountOwnerMemberId: string | null;
  }>;
  categoryCatalog: Array<{
    id: string;
    name: string;
  }>;
  members: Array<{
    id: string;
    displayName: string;
  }>;
  summary: {
    queueCount: number;
  };
};

export function duplicateMerchantGroup(queue: ReviewResponse["queue"]) {
  const groups = new Map<string, ReviewResponse["queue"]>();
  for (const row of queue) {
    const merchant = row.merchantRaw?.trim().toLocaleLowerCase();
    if (!merchant) continue;
    const list = groups.get(merchant) ?? [];
    list.push(row);
    groups.set(merchant, list);
  }
  return [...groups.values()].find((rows) => rows.length >= 2) ?? null;
}

export async function loadReviewData(page: Page) {
  const response = await page.request.get("/api/imports/review?page=1&pageSize=50");
  expect(response.ok()).toBeTruthy();
  return response.json() as Promise<ReviewResponse>;
}

export async function readReviewBoardMetrics(page: Page) {
  return page.evaluate(() => {
    const shell = document.querySelector(".app-shell");
    const scrollport = document.querySelector(".app-main-scroll");
    const workspace = document.querySelector(".review-workspace");
    const board = document.querySelector(".review-board");
    const wrap = document.querySelector(".review-table-wrap");
    const detail = document.querySelector(".review-detail");
    const nav = document.querySelector(".app-mobile-nav");
    if (
      !(shell instanceof HTMLElement)
      || !(scrollport instanceof HTMLElement)
      || !(workspace instanceof HTMLElement)
      || !(board instanceof HTMLElement)
    ) {
      return null;
    }

    const navVisible = nav instanceof HTMLElement && getComputedStyle(nav).display !== "none";
    const columns = getComputedStyle(board).gridTemplateColumns.split(" ").filter(Boolean);
    return {
      shellOverflow: getComputedStyle(shell).overflow,
      scrollportOverflowX: getComputedStyle(scrollport).overflowX,
      locked: workspace.classList.contains("review-workspace-locked"),
      scrollportScrollTop: scrollport.scrollTop,
      documentOverflow: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      boardBottom: board.getBoundingClientRect().bottom,
      navTop: navVisible && nav instanceof HTMLElement ? nav.getBoundingClientRect().top : null,
      columnCount: columns.length,
      detailPosition: detail instanceof HTMLElement ? getComputedStyle(detail).position : null,
      wrapScrolls: wrap instanceof HTMLElement && getComputedStyle(wrap).overflowY === "auto",
      paginationTop: document.querySelector('nav[aria-label="Review queue pages"]')?.getBoundingClientRect().top ?? null,
      viewportHeight: window.innerHeight,
    };
  });
}
