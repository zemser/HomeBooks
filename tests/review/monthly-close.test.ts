import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMonthlyCloseSteps,
  getMonthlyCloseHeadline,
} from "../../src/features/home/monthly-close";
import type { AccountExpectationStatus } from "../../src/features/month-close/expectations";
import {
  getMonthCompletenessNextAction,
  getMonthCompletenessProgressCopy,
} from "../../src/features/reporting/presentation";
import { source } from "./source-helpers";

type Completeness = Parameters<typeof buildMonthlyCloseSteps>[0];
type Recurring = Parameters<typeof buildMonthlyCloseSteps>[1];

const month = "2026-08-01";
const reportLink = { href: "/reports?month=2026-08&mode=allocated_period", label: "View monthly report" };

function completeness(overrides: Partial<Completeness> = {}): Completeness {
  return {
    status: "complete",
    importedTransactionCount: 4,
    reviewedTransactionCount: 4,
    pendingTransactionCount: 0,
    unresolvedAttributionCount: 0,
    manualEntryCount: 1,
    ...overrides,
  };
}

function recurring(overrides: Partial<Recurring> = {}): Recurring {
  return { status: "complete", missingRuleTitles: [], pendingFxCount: 0, ...overrides };
}

function build(completenessOverrides: Partial<Completeness> = {}, recurringOverrides: Partial<Recurring> = {}) {
  return buildMonthlyCloseSteps(completeness(completenessOverrides), recurring(recurringOverrides), month);
}

function states(result: ReturnType<typeof buildMonthlyCloseSteps>) {
  return result.steps.map((step) => step.state);
}

function assertSingleCurrentStep(result: ReturnType<typeof buildMonthlyCloseSteps>) {
  const currentSteps = result.steps.filter((step) => step.state === "current");
  assert.equal(currentSteps.length, 1);
  assert.equal(result.currentStep, currentSteps[0]);
  assert.deepEqual(result.currentAction, currentSteps[0].link);
}

const emptyMonth = {
  status: "empty",
  importedTransactionCount: 0,
  reviewedTransactionCount: 0,
  manualEntryCount: 0,
} as const;

test("an empty month starts at the import step", () => {
  const result = build(emptyMonth, { status: "none" });

  assert.deepEqual(states(result), ["current", "upcoming", "upcoming"]);
  assertSingleCurrentStep(result);
  assert.deepEqual(result.currentAction, { href: "/transactions", label: "Import transactions" });
  assert.deepEqual(result.currentAction, getMonthCompletenessNextAction(completeness(emptyMonth), month));
  assert.equal(result.steps[0].detail, "No imported or manual activity yet.");
});

test("a manual-only month skips review and finishes when recurring is settled", () => {
  const result = build({ importedTransactionCount: 0, reviewedTransactionCount: 0, manualEntryCount: 3 });

  assert.deepEqual(states(result), ["done", "done", "done"]);
  assert.equal(result.steps[0].detail, "3 manual entries.");
  assert.equal(result.steps[1].detail, "Manual activity exists and no imported transactions need review.");
});

test("pending review makes review the current step with the completeness next action", () => {
  const pending = completeness({ status: "in_progress", reviewedTransactionCount: 1, pendingTransactionCount: 3 });
  const result = buildMonthlyCloseSteps(pending, recurring({ status: "missing", missingRuleTitles: ["Rent"] }), month);

  assert.deepEqual(states(result), ["done", "current", "upcoming"]);
  assertSingleCurrentStep(result);
  assert.deepEqual(result.currentAction, getMonthCompletenessNextAction(pending, month));
  assert.deepEqual(result.currentAction, { href: "/transactions/review?month=2026-08", label: "Review 3 transactions" });
  assert.equal(result.steps[0].detail, "4 imported transactions and 1 manual entry.");
  assert.equal(result.steps[2].detail, "1 recurring rule is not added for August 2026.");
});

test("unresolved attribution keeps review current and points to people confirmation", () => {
  const unresolved = completeness({ status: "in_progress", unresolvedAttributionCount: 2 });
  const result = buildMonthlyCloseSteps(unresolved, recurring(), month);

  assert.deepEqual(states(result), ["done", "current", "upcoming"]);
  assertSingleCurrentStep(result);
  assert.deepEqual(result.currentAction, getMonthCompletenessNextAction(unresolved, month));
  assert.equal(result.currentAction.label, "Confirm people on 2 transactions");
});

test("missing recurring rows make the recurring step current", () => {
  const result = build({}, { status: "missing", missingRuleTitles: ["Rent", "Gym"] });

  assert.deepEqual(states(result), ["done", "done", "current"]);
  assertSingleCurrentStep(result);
  assert.deepEqual(result.currentAction, { href: "/recurring", label: "Open recurring" });
  assert.equal(result.steps[2].detail, "2 recurring rules are not added for August 2026.");
});

test("recurring rows awaiting FX make the recurring step current", () => {
  const result = build({}, { status: "pending_fx", pendingFxCount: 1 });

  assert.deepEqual(states(result), ["done", "done", "current"]);
  assertSingleCurrentStep(result);
  assert.deepEqual(result.currentAction, { href: "/recurring", label: "Open recurring" });
  assert.equal(result.steps[2].detail, "1 recurring entry awaits currency conversion.");
});

test("a workspace without recurring rules finishes after review", () => {
  const result = build({}, { status: "none" });

  assert.deepEqual(states(result), ["done", "done", "done"]);
  assert.equal(result.currentStep, null);
  assert.deepEqual(result.currentAction, reportLink);
  assert.equal(result.steps[2].link.href, "#home-recurring-cue");
});

test("a future month's recurring rules are not due yet rather than missing", () => {
  const result = build({}, { status: "upcoming" });

  assert.deepEqual(states(result), ["done", "done", "done"]);
  assert.deepEqual(result.currentAction, reportLink);
  assert.equal(result.steps[2].detail, "Recurring entries are added once August 2026 begins.");
});

test("an upcoming recurring status does not skip an empty future month's import step", () => {
  const result = build(emptyMonth, { status: "upcoming" });

  assert.deepEqual(states(result), ["current", "upcoming", "upcoming"]);
  assertSingleCurrentStep(result);
});

const pendingFx = [{ currency: "USD", amount: "40.00", count: 1, flow: "debit" as const }];

function assertPendingFxKeepsReportStepCurrent(result: ReturnType<typeof buildMonthlyCloseSteps>) {
  assert.deepEqual(states(result), ["done", "done", "current"]);
  assertSingleCurrentStep(result);
  assert.deepEqual(result.currentAction, reportLink);
  assert.equal(
    result.steps[2].detail,
    "Every recurring rule has its entry for this month. Some amounts are awaiting currency conversion.",
  );
  for (const step of result.steps) {
    assert.doesNotMatch(step.detail, /0 classified transactions/);
  }
}

test("an imported month with amounts awaiting FX keeps the report step current", () => {
  const result = build({ status: "in_progress", pendingFx });

  assertPendingFxKeepsReportStepCurrent(result);
  assert.equal(
    result.steps[1].detail,
    "All 4 imported transactions are classified. Some amounts are awaiting currency conversion.",
  );
  assert.deepEqual(getMonthlyCloseHeadline({ status: "in_progress" }, recurring()).badge, {
    label: "In progress",
    tone: "warning",
  });
});

test("a manual-only month with amounts awaiting FX keeps the report step current", () => {
  const result = build({
    status: "in_progress",
    importedTransactionCount: 0,
    reviewedTransactionCount: 0,
    manualEntryCount: 2,
    pendingFx,
  });

  assertPendingFxKeepsReportStepCurrent(result);
  assert.equal(
    result.steps[1].detail,
    "No imported transactions need review. Some amounts are awaiting currency conversion.",
  );
});

test("missing recurring rows still take priority over amounts awaiting FX", () => {
  const result = build({ status: "in_progress", pendingFx }, { status: "missing", missingRuleTitles: ["Rent"] });

  assert.deepEqual(states(result), ["done", "done", "current"]);
  assert.deepEqual(result.currentAction, { href: "/recurring", label: "Open recurring" });
  assert.equal(result.steps[2].detail, "1 recurring rule is not added for August 2026.");
});

test("a fully done month has no current step and links to the report", () => {
  const result = build();

  assert.deepEqual(states(result), ["done", "done", "done"]);
  assert.equal(result.currentStep, null);
  assert.deepEqual(result.currentAction, reportLink);
  assert.deepEqual(result.currentAction, getMonthCompletenessNextAction(completeness(), month));
  assert.deepEqual(result.steps[1].link, { href: "/transactions/all?month=2026-08", label: "View transactions" });
});

test("the headline keeps the completeness tone and calls a finished month ready", () => {
  assert.deepEqual(getMonthlyCloseHeadline({ status: "empty" }, { status: "none" }), {
    tone: "info",
    badge: { label: "Empty", tone: "neutral" },
    titleSuffix: null,
  });
  assert.deepEqual(getMonthlyCloseHeadline({ status: "in_progress" }, { status: "missing" }), {
    tone: "warning",
    badge: { label: "In progress", tone: "warning" },
    titleSuffix: null,
  });
  assert.deepEqual(getMonthlyCloseHeadline({ status: "complete" }, { status: "upcoming" }), {
    tone: "positive",
    badge: { label: "Month ready", tone: "positive" },
    titleSuffix: null,
  });
});

test("a complete month with missing or unconverted recurring rows turns the headline into a warning", () => {
  assert.deepEqual(getMonthlyCloseHeadline({ status: "complete" }, { status: "missing" }), {
    tone: "warning",
    badge: null,
    titleSuffix: "Recurring not added",
  });
  assert.equal(getMonthlyCloseHeadline({ status: "complete" }, { status: "pending_fx" }).tone, "warning");
});

function expectedLine(displayName: string, status: AccountExpectationStatus, ownerName: string | null = "Member A") {
  return {
    accountId: displayName,
    displayName,
    ownerMemberId: ownerName ? "member-a" : null,
    ownerName,
    sourceName: null,
    status,
    transactionCount: status === "received" ? 3 : 0,
    lastTransactionDate: "2026-07-20",
    expectedUntilMonth: null,
  };
}

test("a reviewed past month with a waiting card keeps the import step current", () => {
  const waiting = completeness({
    status: "in_progress",
    waitingAccountCount: 1,
    showAccountOwners: true,
    expectedAccounts: [expectedLine("Card A", "received"), expectedLine("Card B", "waiting", "Member B")],
  });
  const result = buildMonthlyCloseSteps(waiting, recurring(), month);

  assert.deepEqual(states(result), ["current", "upcoming", "upcoming"]);
  assertSingleCurrentStep(result);
  assert.deepEqual(result.currentAction, { href: "/transactions", label: "Import statements" });
  assert.deepEqual(result.currentAction, getMonthCompletenessNextAction(waiting, month));
  assert.equal(result.steps[0].detail, "4 imported transactions and 1 manual entry.");
  assert.equal(result.steps[1].detail, "All 4 imported transactions are classified.");
  assert.deepEqual(getMonthlyCloseHeadline(waiting, recurring()), {
    tone: "warning",
    badge: { label: "1 statement waiting", tone: "warning" },
    titleSuffix: null,
  });
});

test("the import step detail leaves waiting card names to the statement lines", () => {
  const result = build({
    status: "in_progress",
    waitingAccountCount: 2,
    showAccountOwners: false,
    expectedAccounts: [expectedLine("Card A", "waiting"), expectedLine("Card B", "waiting")],
  });

  assert.equal(result.steps[0].detail, "4 imported transactions and 1 manual entry.");
  assert.equal(result.steps[0].showAccountOwners, false);
});

test("skipped card lines do not block the month", () => {
  const result = build({
    waitingAccountCount: 0,
    expectedAccounts: [expectedLine("Card A", "skipped")],
  });

  assert.deepEqual(states(result), ["done", "done", "done"]);
  assert.equal(result.steps[0].detail, "4 imported transactions and 1 manual entry.");
  assert.equal(getMonthlyCloseHeadline({ status: "complete", waitingAccountCount: 0 }, recurring()).badge?.label, "Month ready");
});

test("due card lines in the current month block completeness and read as due, not waiting", () => {
  const due = completeness({
    status: "in_progress",
    waitingAccountCount: 0,
    dueAccountCount: 2,
    expectedAccounts: [expectedLine("Card A", "received"), expectedLine("Card B", "due"), expectedLine("Card C", "due")],
  });
  const result = buildMonthlyCloseSteps(due, recurring(), month);

  assert.deepEqual(states(result), ["current", "upcoming", "upcoming"]);
  assertSingleCurrentStep(result);
  assert.deepEqual(result.currentAction, { href: "/transactions", label: "Import statements" });
  assert.equal(result.steps[1].detail, "All 4 imported transactions are classified.");
  assert.deepEqual(getMonthlyCloseHeadline(due, recurring()), {
    tone: "warning",
    badge: { label: "2 statements due this month", tone: "warning" },
    titleSuffix: null,
  });
  const progress = getMonthCompletenessProgressCopy(due);
  assert.match(progress, /^2 statements due this month\./);
  assert.doesNotMatch(progress, /waiting|missing/);
});

test("upcoming card lines in a future month add no due or waiting copy", () => {
  const future = completeness({
    status: "empty",
    importedTransactionCount: 0,
    reviewedTransactionCount: 0,
    manualEntryCount: 0,
    waitingAccountCount: 0,
    dueAccountCount: 0,
    expectedAccounts: [expectedLine("Card A", "upcoming")],
  });
  const result = buildMonthlyCloseSteps(future, recurring(), month);

  assert.equal(result.currentAction.label, "Import transactions");
  assert.doesNotMatch(getMonthlyCloseHeadline(future, recurring()).badge?.label ?? "", /due|waiting/i);
  assert.doesNotMatch(getMonthCompletenessProgressCopy(future), /due|waiting/i);
});

test("only the import step carries the card lines, not-expected cards, and the owner switch", () => {
  const lines = [expectedLine("Card A", "received"), expectedLine("Card B", "waiting", "Member B")];
  const notExpectedAccounts = [{ accountId: "card-c", displayName: "Card C", ownerName: "Member A", expectedUntilMonth: "2026-06-01" }];
  const result = build({ status: "in_progress", waitingAccountCount: 1, showAccountOwners: true, expectedAccounts: lines, notExpectedAccounts });

  const [importStep, ...laterSteps] = result.steps;
  assert.deepEqual(importStep.accountLines, lines);
  assert.deepEqual(importStep.notExpectedAccounts, notExpectedAccounts);
  assert.equal(importStep.showAccountOwners, true);
  for (const step of laterSteps) {
    assert.equal(step.accountLines, undefined);
  }
  assert.deepEqual(build({ showAccountOwners: undefined }).steps[0].showAccountOwners, false);
});

test("Home reads recurring status through one per-request cached loader", async () => {
  const [loader, page, cue] = await Promise.all([
    source("src/features/home/request-recurring-status.ts"),
    source("src/app/(app)/page.tsx"),
    source("src/components/home/home-recurring-cue.tsx"),
  ]);

  assert.match(loader, /export const getRequestHomeRecurringStatus = cache\(/);
  for (const consumer of [page, cue]) {
    assert.match(consumer, /getRequestHomeRecurringStatus\(month\)/);
    assert.doesNotMatch(consumer, /getWorkspaceHomeRecurringStatus/);
  }
});

function ruleLine(title: string, status: "waiting" | "due" | "skipped" | "entered", amountVaries = true) {
  return {
    ruleId: title,
    title,
    ownerName: null,
    amountVaries,
    status,
    enteredAmount: status === "entered" ? "120.000000" : null,
    currency: "ILS",
    suggestedAmount: "100",
  };
}

test("a waiting variable rule points the recurring step at the amount lines", () => {
  const waiting = completeness({ status: "in_progress", waitingRecurringCount: 1 });
  const lines = [ruleLine("Salary", "waiting"), ruleLine("Rent", "skipped", false)];
  const result = buildMonthlyCloseSteps(waiting, recurring({ status: "missing", missingRuleTitles: ["Salary"], ruleLines: lines }), month);

  assert.deepEqual(states(result), ["done", "done", "current"]);
  assert.deepEqual(result.currentAction, { href: "#month-close-recurring", label: "Enter recurring amounts" });
  assert.deepEqual(result.steps[2].recurringLines, lines);
  assert.equal(result.steps[2].detail, "1 recurring amount to enter for August 2026.");
  assert.equal(result.steps[1].detail, "All 4 imported transactions are classified.");
  assert.deepEqual(getMonthlyCloseHeadline(waiting, recurring({ status: "missing" })).badge, {
    label: "1 recurring entry waiting",
    tone: "warning",
  });
  assert.deepEqual(getMonthCompletenessNextAction(waiting, month), {
    href: "/?month=2026-08#month-close-recurring",
    label: "Finish recurring entries",
  });
});

test("a waiting fixed rule still opens the recurring page", () => {
  const lines = [ruleLine("Salary", "waiting"), ruleLine("Rent", "waiting", false)];
  const result = build({ status: "in_progress", waitingRecurringCount: 2 }, { status: "missing", missingRuleTitles: ["Salary", "Rent"], ruleLines: lines });

  assert.deepEqual(result.currentAction, { href: "/recurring", label: "Open recurring" });
  assert.equal(
    getMonthlyCloseHeadline({ status: "in_progress", waitingAccountCount: 1, waitingRecurringCount: 2 }, recurring()).badge?.label,
    "1 statement and 2 recurring entries waiting",
  );
});
