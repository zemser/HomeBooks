import { expect, test, type Page } from "@playwright/test";
import axe from "axe-core";

import {
  connectTestDatabase,
  createCardWorkspace,
  runTeardown,
  statementLine,
  utcMonthFromNow,
} from "./month-close-fixtures";

async function expectNoSeriousAccessibilityViolations(page: Page) {
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => {
    const axe = (window as typeof window & {
      axe: {
        run: (
          context: Document,
          options: { runOnly: { type: "tag"; values: string[] } },
        ) => Promise<{
          violations: Array<{
            id: string;
            impact: string | null;
            help: string;
            nodes: Array<{ target: string[] }>;
          }>;
        }>;
      };
    }).axe;
    const result = await axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    return result.violations
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        help: violation.help,
        targets: violation.nodes.flatMap((node) => node.target),
      }));
  });

  expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
}

async function expectMonthlyCloseStepsExpanded(page: Page) {
  const toggle = page.getByTestId("home-monthly-close").getByRole("button", { name: /^(Show|Hide) steps$/ });
  if ((await toggle.getAttribute("aria-expanded")) === "false") {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("list", { name: /^Monthly close steps for / })).toBeVisible();
}

for (const route of [
  "/",
  "/sign-in",
  "/transactions",
  "/transactions/review",
  "/transactions/all",
  "/more",
  "/recurring",
  "/reports",
  "/reports?view=year",
  "/investments",
  "/settlements",
  "/settings",
] as const) {
  test(`${route} has no serious or critical automated accessibility violations`, async ({ page }) => {
    await page.goto(route);
    await expect(page.getByRole("main")).toBeVisible();
    if (route === "/") {
      await expect(page.getByTestId("home-content")).toBeVisible();
      await expect(page.getByTestId("home-portfolio-card")).toBeVisible();
      await expectMonthlyCloseStepsExpanded(page);
    }
    if (route === "/sign-in") {
      await expect(page.getByRole("heading").first()).toBeVisible();
    }
    if (route === "/transactions") {
      await expect(page.getByTestId("transactions-import-content")).toBeVisible();
      await expect(page.getByLabel("Statement file")).toBeAttached();
    }
    if (route === "/reports") {
      await expect(page.getByTestId("reports-content")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Report view" })).toBeVisible();
    }
    if (route === "/investments") {
      await expect(page.getByTestId("investments-content")).toBeVisible();
    }
    if (route === "/settlements") {
      await expect(page.getByTestId("settlements-content")).toBeVisible();
    }
    if (route === "/settings") {
      await expect(page.getByTestId("settings-content")).toBeVisible();
    }
    if (route.includes("view=year")) {
      await expect(page.getByTestId("reports-content")).toBeVisible();
      await expect(page.getByRole("button", { name: "Download", exact: true })).toBeVisible();
    }
    await expectNoSeriousAccessibilityViolations(page);
  });
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`/ statement lines with the card menu open have no serious violations at ${viewport.width}px`, async ({ page }) => {
    test.skip(!process.env.TEST_DATABASE_URL, "Requires the local test database to create the card workspace.");
    await page.setViewportSize(viewport);
    const db = await connectTestDatabase();
    const lastMonth = utcMonthFromNow(-1);
    let cleanup: (() => Promise<void>) | null = null;
    let bodyPassed = false;
    try {
      ({ cleanup } = await createCardWorkspace(db, {
        name: "Accessibility cards",
        cards: [
          { name: "Card Alpha", transactionMonths: [utcMonthFromNow(-2), lastMonth] },
          { name: "Card Beta", transactionMonths: [utcMonthFromNow(-2)] },
        ],
      }));
      await page.goto(`/?month=${lastMonth}`);
      const beta = statementLine(page, "Card Beta");
      await expect(beta).toHaveAttribute("data-line-status", "waiting");
      await expect(beta).not.toContainText("·");
      await expect(beta.getByRole("button", { name: /^More actions/ })).toHaveCount(0);
      const menuTrigger = statementLine(page, "Card Alpha").getByRole("button", { name: "More actions for Card Alpha" });
      const box = await menuTrigger.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(viewport.width < 640 ? 44 : 24);
      await menuTrigger.click();
      await expect(page.getByRole("menuitem", { name: "Stop expecting this card" })).toBeVisible();
      await expectNoSeriousAccessibilityViolations(page);
      bodyPassed = true;
    } finally {
      await runTeardown([async () => cleanup?.(), () => db.end()], { bodyPassed });
    }
  });
}

test.describe("mobile accessibility", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("/ has no serious or critical automated accessibility violations on mobile", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByTestId("home-content")).toBeVisible();
    await expect(page.getByTestId("home-portfolio-card")).toBeVisible();
    await expectMonthlyCloseStepsExpanded(page);
    await expect(page.locator(".app-mobile-header")).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Primary mobile navigation" }),
    ).toBeVisible();
    await expectNoSeriousAccessibilityViolations(page);
  });
});
