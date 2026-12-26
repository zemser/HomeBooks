import assert from "node:assert/strict";
import test from "node:test";

import { badgeVariants } from "../../src/components/ui/badge";
import { buttonVariants } from "../../src/components/ui/button";
import { cardVariants } from "../../src/components/ui/card";
import {
  formatMoneyDisplayValue,
  resolveMoneyTone,
} from "../../src/components/ui/money-amount";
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

test("formatMoneyDisplayValue formats standard, signed, and whole-unit amounts consistently", () => {
  assert.equal(formatMoneyDisplayValue(1234.5, "ILS"), "1,234.50 ILS");
  assert.equal(formatMoneyDisplayValue(1234.5), "1,234.50");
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
    formatMoneyDisplayValue(250, "ILS", {
      whole: true,
      signDisplay: "exceptZero",
    }),
    "+250 ILS",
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

test("cn merges conflicting Tailwind utilities predictably", () => {
  assert.equal(cn("px-2 py-1 text-muted", false && "hidden", "px-4 text-primary"), "py-1 px-4 text-primary");
});
