import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { computeSpendingScopeBreakdown } from "../../src/components/home/spending-scope-bar";
import { badgeVariants } from "../../src/components/ui/badge";
import { buttonVariants } from "../../src/components/ui/button";
import { cardVariants } from "../../src/components/ui/card";
import { resolveCreatedCategorySelection } from "../../src/components/ui/category-picker";
import { matchesAccept } from "../../src/components/ui/dropzone";
import { resolveLinkTabState } from "../../src/components/ui/link-tabs";
import {
  formatMoneyDisplayValue,
  resolveMoneyTone,
} from "../../src/components/ui/money-amount";
import { DataTableRow } from "../../src/components/ui/data-table";
import { Kbd } from "../../src/components/ui/kbd";
import { computeMonthStepperBounds, MonthStepper } from "../../src/components/ui/month-stepper";
import { resolveSegmentedFocusIndex } from "../../src/components/ui/segmented-control";
import { StatusBanner } from "../../src/components/ui/status-banner";
import { cn } from "../../src/lib/cn";

test("resolveMoneyTone keeps routine amounts neutral by default and maps auto polarity", () => {
  assert.equal(resolveMoneyTone(425.5), "neutral");
  assert.equal(resolveMoneyTone(-425.5), "neutral");
  assert.equal(resolveMoneyTone(0), "neutral");

  assert.equal(resolveMoneyTone(150, "auto"), "positive");
  assert.equal(resolveMoneyTone(-150, "auto"), "negative");
  assert.equal(resolveMoneyTone(0, "auto"), "neutral");

  assert.equal(resolveMoneyTone(-50, "positive"), "positive");
  assert.equal(resolveMoneyTone(50, "negative"), "negative");
  assert.equal(resolveMoneyTone(50, "muted"), "muted");
});

test("MoneyAmount helpers normalize negative/near-zero values and handle non-finite inputs safely", () => {
  assert.equal(resolveMoneyTone(-0, "auto"), "neutral");
  assert.equal(resolveMoneyTone(-0.001, "auto"), "neutral");
  assert.equal(resolveMoneyTone(0.001, "auto"), "neutral");
  assert.equal(resolveMoneyTone(-0.4, "auto", { whole: true }), "neutral");
  assert.equal(resolveMoneyTone(0.4, "auto", { whole: true }), "neutral");
  assert.equal(resolveMoneyTone(-0.5, "auto", { whole: true }), "negative");
  assert.equal(resolveMoneyTone(0.5, "auto", { whole: true }), "positive");
  assert.equal(resolveMoneyTone(Number.NaN, "auto"), "neutral");
  assert.equal(resolveMoneyTone(Number.POSITIVE_INFINITY, "auto"), "neutral");
  assert.equal(resolveMoneyTone(Number.NEGATIVE_INFINITY, "auto"), "neutral");

  assert.equal(formatMoneyDisplayValue(-0), "0.00");
  assert.equal(formatMoneyDisplayValue(-0, "USD", { signDisplay: "exceptZero" }), "0.00 USD");
  assert.equal(formatMoneyDisplayValue(-0.001), "0.00");
  assert.equal(formatMoneyDisplayValue(-0.001, "ILS", { signDisplay: "exceptZero" }), "0.00 ILS");
  assert.equal(formatMoneyDisplayValue(-0.4, "ILS", { whole: true }), "0 ILS");
  assert.equal(
    formatMoneyDisplayValue(-0.4, "ILS", { whole: true, signDisplay: "exceptZero" }),
    "0 ILS",
  );
  assert.equal(formatMoneyDisplayValue(0), "0.00");
  assert.equal(formatMoneyDisplayValue(0, "ILS", { whole: true }), "0 ILS");

  for (const nonFinite of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(formatMoneyDisplayValue(nonFinite), "-");
    assert.equal(formatMoneyDisplayValue(nonFinite, "USD"), "-");
    assert.equal(formatMoneyDisplayValue(nonFinite, "ILS", { whole: true }), "-");
  }
});

test("formatMoneyDisplayValue formats standard, signed, and whole-unit amounts consistently", () => {
  assert.equal(formatMoneyDisplayValue(1234.5, "ILS"), "1,234.50 ILS");
  assert.equal(formatMoneyDisplayValue(1234.5), "1,234.50");
  assert.equal(formatMoneyDisplayValue(420, "USD", { signDisplay: "auto" }), "420.00 USD");
  assert.equal(formatMoneyDisplayValue(-420, "USD", { signDisplay: "auto" }), "-420.00 USD");
  assert.equal(
    formatMoneyDisplayValue(420, "USD", { signDisplay: "exceptZero" }),
    "+420.00 USD",
  );
  assert.equal(
    formatMoneyDisplayValue(-420, "USD", { signDisplay: "exceptZero" }),
    "-420.00 USD",
  );
  assert.equal(
    formatMoneyDisplayValue(0, "USD", { signDisplay: "exceptZero" }),
    "0.00 USD",
  );
  assert.equal(
    formatMoneyDisplayValue(18940.6, "ILS", { whole: true }),
    "18,941 ILS",
  );
  assert.equal(
    formatMoneyDisplayValue(-18940.6, "ILS", { whole: true, signDisplay: "auto" }),
    "-18,941 ILS",
  );
  assert.equal(
    formatMoneyDisplayValue(250, "ILS", {
      whole: true,
      signDisplay: "exceptZero",
    }),
    "+250 ILS",
  );
  assert.equal(
    formatMoneyDisplayValue(-250, "ILS", {
      whole: true,
      signDisplay: "exceptZero",
    }),
    "-250 ILS",
  );
});

test("UI CVA variants emit semantic design tokens and reduced-motion-safe interactions", () => {
  const primaryButton = buttonVariants({ variant: "primary", size: "md" });
  assert.match(primaryButton, /\bbg-accent-primary\b/);
  assert.match(primaryButton, /\btext-accent-on-primary\b/);
  assert.ok(primaryButton.includes("motion-safe:active:scale-[0.98]"));

  const dangerButton = buttonVariants({ variant: "danger" });
  assert.match(dangerButton, /\btext-status-negative\b/);
  assert.match(dangerButton, /\bbg-status-negative-bg\b/);

  const defaultCard = cardVariants({ variant: "default" });
  assert.match(defaultCard, /\bbg-surface\b/);
  assert.match(defaultCard, /\bborder-default\b/);

  const warningBadge = badgeVariants({ tone: "warning", size: "sm" });
  assert.match(warningBadge, /\btext-status-warning\b/);
  assert.match(warningBadge, /\bbg-status-warning-bg\b/);
  assert.match(warningBadge, /\bborder-status-warning-border\b/);
});

test("cn merges conflicting Tailwind utilities including custom @theme shadows", () => {
  assert.equal(
    cn("px-2 py-1 text-muted", false && "hidden", "px-4 text-primary"),
    "py-1 px-4 text-primary",
  );
  assert.equal(cn("shadow-card", "shadow-none"), "shadow-none");
  assert.equal(cn("shadow-popover", "shadow-sm"), "shadow-sm");
  assert.equal(cn("shadow-sm", "shadow-card"), "shadow-card");
  assert.equal(cn("shadow-none", "shadow-popover"), "shadow-popover");
});

test("computeMonthStepperBounds normalizes MonthKeys, steps sparse allowedMonths, and stays deterministic when unbounded", () => {
  const normalized = computeMonthStepperBounds({
    value: "2026-03-01",
    allowedMonths: ["2026-05-01", "2026-03-01", "2026-03"],
  });
  assert.deepEqual(normalized.sortedAllowed, ["2026-03", "2026-05"]);
  assert.equal(normalized.normalizedValue, "2026-03");
  assert.equal(normalized.effectiveMax, "2026-05");
  assert.equal(normalized.prevTarget, null);
  assert.equal(normalized.nextTarget, "2026-05");

  const sparseMiddle = computeMonthStepperBounds({
    value: "2026-03",
    allowedMonths: ["2026-01-01", "2026-03-01", "2026-06-01"],
  });
  assert.deepEqual(sparseMiddle.sortedAllowed, ["2026-01", "2026-03", "2026-06"]);
  assert.equal(sparseMiddle.effectiveMax, "2026-06");
  assert.equal(sparseMiddle.prevTarget, "2026-01");
  assert.equal(sparseMiddle.nextTarget, "2026-06");

  const sparseClamped = computeMonthStepperBounds({
    value: "2026-03",
    min: "2026-02-01",
    max: "2026-05-01",
    allowedMonths: ["2026-01-01", "2026-03-01", "2026-06-01"],
  });
  assert.equal(sparseClamped.normalizedMin, "2026-02");
  assert.equal(sparseClamped.effectiveMax, "2026-05");
  assert.equal(sparseClamped.prevTarget, null);
  assert.equal(sparseClamped.nextTarget, null);

  const unbounded = computeMonthStepperBounds({ value: "2026-12" });
  assert.equal(unbounded.effectiveMax, undefined);
  assert.equal(unbounded.sortedAllowed, undefined);
  assert.equal(unbounded.prevTarget, "2026-11");
  assert.equal(unbounded.nextTarget, "2027-01");

  const emptyValue = computeMonthStepperBounds({ value: "" });
  assert.equal(emptyValue.normalizedValue, "");
  assert.equal(emptyValue.prevTarget, null);
  assert.equal(emptyValue.nextTarget, null);
});

test("computeMonthStepperBounds keeps Next enabled below the earliest month while Previous stays bounded", () => {
  const beforeEarliest = computeMonthStepperBounds({
    value: "2026-01",
    min: "2026-04",
    max: "2026-06",
  });
  assert.equal(beforeEarliest.prevTarget, null);
  assert.equal(beforeEarliest.nextTarget, "2026-02");

  const sparseBeforeEarliest = computeMonthStepperBounds({
    value: "2026-01",
    min: "2026-04",
    allowedMonths: ["2026-02", "2026-04", "2026-06"],
  });
  assert.equal(sparseBeforeEarliest.prevTarget, null);
  assert.equal(sparseBeforeEarliest.nextTarget, "2026-04");

  const sparseOnlyBelowMin = computeMonthStepperBounds({
    value: "2026-01",
    min: "2026-04",
    allowedMonths: ["2026-02", "2026-03"],
  });
  assert.equal(sparseOnlyBelowMin.nextTarget, null);

  const atEarliest = computeMonthStepperBounds({ value: "2026-04", min: "2026-04", max: "2026-06" });
  assert.equal(atEarliest.prevTarget, null);
  assert.equal(atEarliest.nextTarget, "2026-05");

  const atLatest = computeMonthStepperBounds({ value: "2026-06", min: "2026-04", max: "2026-06" });
  assert.equal(atLatest.prevTarget, "2026-05");
  assert.equal(atLatest.nextTarget, null);
});

test("matchesAccept validates extensions, MIME wildcards, exact MIME types, and open accept rules", () => {
  assert.equal(matchesAccept({ name: "statement.CSV", type: "" }, ".csv,.xlsx"), true);
  assert.equal(
    matchesAccept(
      {
        name: "report.xlsx",
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      ".csv,.xlsx",
    ),
    true,
  );
  assert.equal(matchesAccept({ name: "invoice.pdf", type: "application/pdf" }, ".csv,.xlsx"), false);
  assert.equal(matchesAccept({ name: "photo.png", type: "image/png" }, ".csv,.xlsx"), false);

  assert.equal(matchesAccept({ name: "receipt.png", type: "image/png" }, "image/*"), true);
  assert.equal(matchesAccept({ name: "statement.csv", type: "text/csv" }, "image/*"), false);

  assert.equal(matchesAccept({ name: "export.txt", type: "text/csv" }, "text/csv"), true);
  assert.equal(
    matchesAccept({ name: "export.csv", type: "text/csv; charset=utf-8" }, "text/csv"),
    true,
  );
  assert.equal(matchesAccept({ name: "invoice.pdf", type: "application/pdf" }, "text/csv"), false);

  assert.equal(matchesAccept({ name: "anything.bin", type: "application/octet-stream" }), true);
  assert.equal(matchesAccept({ name: "anything.bin", type: "" }, ""), true);
  assert.equal(matchesAccept({ name: "anything.bin", type: "" }, "   "), true);
});

test("resolveSegmentedFocusIndex targets active enabled options and falls back safely", () => {
  const options = [
    { value: "month", disabled: false },
    { value: "quarter", disabled: true },
    { value: "year", disabled: false },
  ] as const;

  assert.equal(resolveSegmentedFocusIndex(options, "year"), 2);
  assert.equal(resolveSegmentedFocusIndex(options, "quarter"), 0);
  assert.equal(resolveSegmentedFocusIndex(options, "missing" as "month"), 0);

  const leadingDisabled = [
    { value: "a", disabled: true },
    { value: "b", disabled: false },
    { value: "c", disabled: false },
  ] as const;
  assert.equal(resolveSegmentedFocusIndex(leadingDisabled, "a"), 1);

  const allDisabled = [
    { value: "a", disabled: true },
    { value: "b", disabled: true },
  ] as const;
  assert.equal(resolveSegmentedFocusIndex(allDisabled, "a"), -1);
  assert.equal(resolveSegmentedFocusIndex([], "a"), -1);
});

test("computeSpendingScopeBreakdown handles largest-remainder rounding, net credits, and empty states", () => {
  const threeEqual = computeSpendingScopeBreakdown([
    { key: "shared", label: "Shared", expenseTotal: 100 },
    { key: "alex", label: "Alex", expenseTotal: 100 },
    { key: "dana", label: "Dana", expenseTotal: 100 },
  ]);
  assert.equal(threeEqual.totalPositive, 300);
  assert.equal(threeEqual.hasNetCredit, false);
  assert.deepEqual(
    threeEqual.items.map((item) => item.sharePercent),
    [34, 33, 33],
  );
  assert.equal(
    threeEqual.items.reduce((sum, item) => sum + item.sharePercent, 0),
    100,
  );
  assert.equal(
    threeEqual.barAriaLabel,
    "Spending by scope: Shared 34%, Alex 33%, Dana 33%",
  );

  const mixedWithCredit = computeSpendingScopeBreakdown([
    { key: "shared", label: "Shared", expenseTotal: 200 },
    { key: "alex", label: "Alex", expenseTotal: 100 },
    { key: "dana", label: "Dana", expenseTotal: -50 },
  ]);
  assert.equal(mixedWithCredit.totalPositive, 300);
  assert.equal(mixedWithCredit.hasNetCredit, true);
  assert.deepEqual(
    mixedWithCredit.items.map((item) => ({
      key: item.key,
      sharePercent: item.sharePercent,
      isNetCredit: item.isNetCredit,
    })),
    [
      { key: "shared", sharePercent: 67, isNetCredit: false },
      { key: "alex", sharePercent: 33, isNetCredit: false },
      { key: "dana", sharePercent: 0, isNetCredit: true },
    ],
  );
  assert.equal(
    mixedWithCredit.items
      .filter((item) => !item.isNetCredit)
      .reduce((sum, item) => sum + item.sharePercent, 0),
    100,
  );
  assert.equal(
    mixedWithCredit.barAriaLabel,
    "Spending by scope: Shared 67%, Alex 33%, Dana net credit",
  );

  const allZero = computeSpendingScopeBreakdown([
    { key: "shared", label: "Shared", expenseTotal: 0 },
    { key: "alex", label: "Alex", expenseTotal: 0 },
  ]);
  assert.equal(allZero.totalPositive, 0);
  assert.equal(allZero.hasNetCredit, false);
  assert.equal(
    allZero.barAriaLabel,
    "Spending by scope: no recorded spending for this month",
  );

  const allNegative = computeSpendingScopeBreakdown([
    { key: "shared", label: "Shared", expenseTotal: -80 },
    { key: "alex", label: "Alex", expenseTotal: -20 },
  ]);
  assert.equal(allNegative.totalPositive, 0);
  assert.equal(allNegative.hasNetCredit, true);
  assert.equal(
    allNegative.barAriaLabel,
    "Spending by scope: net credits recorded (Shared, Alex)",
  );
});

test("StatusBanner lets the action wrap below the message instead of squeezing it", () => {
  const markup = renderToStaticMarkup(
    createElement(StatusBanner, { tone: "warning", title: "November 2026", action: "Review" }, "Message"),
  );

  assert.match(markup, /\bflex-\[1_1_16rem\]/);
});

test("resolveLinkTabState lets a pending tab highlight while aria-current stays on the route", () => {
  assert.deepEqual(resolveLinkTabState({}), { isCurrent: false, isActive: false });
  assert.deepEqual(resolveLinkTabState({ active: true }), { isCurrent: true, isActive: true });
  assert.deepEqual(resolveLinkTabState({ current: true }), { isCurrent: true, isActive: true });
  assert.deepEqual(resolveLinkTabState({ active: false, current: true }), { isCurrent: true, isActive: false });
  assert.deepEqual(resolveLinkTabState({ active: true, current: false }), { isCurrent: false, isActive: true });
});

test("DataTableRow exposes data-selected only while selected", () => {
  const render = (selected: boolean) =>
    renderToStaticMarkup(
      createElement("table", null, createElement("tbody", null, createElement(DataTableRow, { selected }, createElement("td", null, "x")))),
    );

  assert.match(render(true), /data-selected="true"/);
  assert.doesNotMatch(render(false), /data-selected/);
});

test("MonthStepper swaps the all-months toggle for a return-to-latest action and hides stepping", () => {
  const returnToLatest = { label: "Latest month", month: "2026-11" };
  const allMonths = renderToStaticMarkup(
    createElement(MonthStepper, { value: "", onChange: () => {}, allowAll: true, returnToLatest }),
  );
  const scoped = renderToStaticMarkup(
    createElement(MonthStepper, { value: "2026-11", onChange: () => {}, allowAll: true, returnToLatest }),
  );
  const plainAll = renderToStaticMarkup(
    createElement(MonthStepper, { value: "", onChange: () => {}, allowAll: true }),
  );

  assert.match(allMonths, /Latest month/);
  assert.doesNotMatch(allMonths, /aria-pressed/);
  assert.match(allMonths, /aria-label="Previous month"[^>]*aria-hidden="true"/);
  assert.match(scoped, />All months</);
  assert.doesNotMatch(scoped, /Latest month/);
  assert.match(plainAll, /aria-pressed="true"/);
});

test("CategoryPicker selects the created category by the id and name onCreateCategory returns", () => {
  assert.deepEqual(resolveCreatedCategorySelection({ id: "category-1", name: "Food" }), { id: "category-1", name: "Food" });
  assert.equal(resolveCreatedCategorySelection(undefined), null);
  assert.equal(resolveCreatedCategorySelection({ id: "", name: "Food" }), null);
  assert.equal(resolveCreatedCategorySelection({ id: "category-1", name: " " }), null);
});

test("Kbd renders a keyboard key with the design-system key styling", () => {
  const markup = renderToStaticMarkup(createElement(Kbd, null, "S"));

  assert.match(markup, /^<kbd /);
  assert.match(markup, /\bborder-default\b/);
  assert.match(markup, />S<\/kbd>$/);
});
