import Link from "next/link";

import {
  MonthCloseAccountLine,
  type MonthCloseAccountLineProps,
  type MonthCloseLineStatus,
} from "@/components/home/month-close-account-line";
import { MonthCloseRecurringLine } from "@/components/home/month-close-recurring-line";
import { MonthlyCloseDisclosure } from "@/components/home/monthly-close-disclosure";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { formatTransactionDateLabel } from "@/features/expenses/presentation";
import type {
  MonthlyCloseStep,
  MonthlyCloseStepState,
  MonthlyCloseSteps,
} from "@/features/home/monthly-close";
import { countWaitingRuleLines } from "@/features/home/recurring-status";
import type { RecurringRuleLineStatus } from "@/features/home/types";
import { countDueLines, countWaitingLines } from "@/features/month-close/expectations";
import { currentMonthString } from "@/features/recurring/utils";
import { describeWaitingLines, MONTH_CLOSE_RECURRING_ID } from "@/features/reporting/presentation";

const STEP_STATE_BADGE: Record<MonthlyCloseStepState, { label: string; tone: BadgeTone }> = {
  done: { label: "Done", tone: "positive" },
  current: { label: "Next", tone: "brand" },
  upcoming: { label: "Later", tone: "neutral" },
};

const STATEMENT_COUNT_LABELS: Array<[MonthCloseLineStatus, string]> = [
  ["received", "received"],
  ["waiting", "waiting"],
  ["skipped", "skipped"],
  ["due", "due this month"],
  ["upcoming", "upcoming"],
];

const RECURRING_COUNT_LABELS: Array<[RecurringRuleLineStatus, string]> = [
  ["entered", "entered"],
  ["waiting", "waiting"],
  ["skipped", "skipped"],
  ["due", "due"],
];

function describeCloseProgress({ steps, currentStep }: MonthlyCloseSteps, monthLabel: string) {
  const accountLines = steps.find((step) => step.id === "import")?.accountLines;
  const waiting = {
    statements: countWaitingLines(accountLines),
    dueStatements: countDueLines(accountLines),
    recurring: countWaitingRuleLines(steps.find((step) => step.id === "recurring")?.recurringLines),
  };
  if (waiting.statements > 0 || waiting.dueStatements > 0 || waiting.recurring > 0) {
    return `${monthLabel}: ${describeWaitingLines(waiting)}.`;
  }
  if (!currentStep) {
    return `All ${steps.length} steps are done.`;
  }
  return `Step ${steps.indexOf(currentStep) + 1} of ${steps.length}: ${currentStep.label}.`;
}

function describeLineCounts<Status extends string>(lines: { status: Status }[], labels: Array<[Status, string]>) {
  return labels
    .map(([status, label]) => [lines.filter((line) => line.status === status).length, label] as const)
    .filter(([count]) => count > 0)
    .map(([count, label]) => `${count} ${label}`)
    .join(" · ");
}

function MonthlyCloseStatements({ step, month, monthLabel }: { step: MonthlyCloseStep; month: string; monthLabel: string }) {
  const lines = step.accountLines ?? [];
  const notExpected = step.notExpectedAccounts ?? [];
  if (lines.length === 0 && notExpected.length === 0) {
    return null;
  }
  const currentMonth = currentMonthString();
  const ownerName = (name: string | null) => (step.showAccountOwners ? name : null);
  const lineProps: MonthCloseAccountLineProps[] = [
    ...lines.map((line) => ({
      month,
      currentMonth,
      accountId: line.accountId,
      displayName: line.displayName,
      ownerName: ownerName(line.ownerName),
      status: line.status,
      transactionCount: line.transactionCount,
      lastTransactionLabel: line.lastTransactionDate ? formatTransactionDateLabel(line.lastTransactionDate) : null,
      lastTransactionMonth: line.lastTransactionDate ? `${line.lastTransactionDate.slice(0, 7)}-01` : null,
      expectedUntilMonth: line.expectedUntilMonth,
    })),
    ...notExpected.map((account) => ({
      month,
      currentMonth,
      accountId: account.accountId,
      displayName: account.displayName,
      ownerName: ownerName(account.ownerName),
      status: "not_expected" as const,
      transactionCount: 0,
      lastTransactionLabel: null,
      lastTransactionMonth: null,
      expectedUntilMonth: account.expectedUntilMonth,
    })),
  ];

  return (
    <div className="basis-full sm:ps-15">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="font-medium">Statements</p>
        {lines.length > 0 ? <p>{describeLineCounts(lines, STATEMENT_COUNT_LABELS)}</p> : null}
      </div>
      <ul aria-label={`Statements for ${monthLabel}`} className="divide-y divide-current/15">
        {lineProps.map((props) => (
          <MonthCloseAccountLine key={props.accountId} {...props} />
        ))}
      </ul>
    </div>
  );
}

function MonthlyCloseRecurringLines({ step, month, monthLabel }: { step: MonthlyCloseStep; month: string; monthLabel: string }) {
  const lines = step.recurringLines ?? [];
  if (lines.length === 0) {
    return null;
  }

  return (
    <div id={MONTH_CLOSE_RECURRING_ID} className="basis-full scroll-mt-6 sm:ps-15">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="font-medium">Recurring entries</p>
        <p>{describeLineCounts(lines, RECURRING_COUNT_LABELS)}</p>
      </div>
      <ul aria-label={`Recurring entries for ${monthLabel}`} className="divide-y divide-current/15">
        {lines.map((line) => (
          <MonthCloseRecurringLine
            key={line.ruleId}
            {...line}
            ownerName={step.showAccountOwners ? line.ownerName : null}
            month={month}
            monthLabel={monthLabel}
          />
        ))}
      </ul>
    </div>
  );
}

function MonthlyCloseStepItem({ step, month, monthLabel }: { step: MonthlyCloseStep; month: string; monthLabel: string }) {
  const badge = STEP_STATE_BADGE[step.state];

  return (
    <li
      className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0"
      data-step-id={step.id}
      data-step-state={step.state}
    >
      <Badge tone={badge.tone} size="sm" className="mt-0.5 w-12 justify-center">
        {badge.label}
      </Badge>
      <div className="min-w-0 flex-[1_1_12rem]">
        <p className="font-medium">{step.label}</p>
        <p className="leading-relaxed">{step.detail}</p>
      </div>
      {step.state === "current" ? null : (
        <Link
          href={step.link.href}
          className="inline-flex min-h-10 items-center rounded-md text-sm font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
        >
          {step.link.label}
        </Link>
      )}
      {step.id === "import" ? <MonthlyCloseStatements step={step} month={month} monthLabel={monthLabel} /> : null}
      {step.id === "recurring" ? <MonthlyCloseRecurringLines step={step} month={month} monthLabel={monthLabel} /> : null}
    </li>
  );
}

export function MonthlyCloseChecklist({
  close,
  month,
  monthLabel,
}: {
  close: MonthlyCloseSteps;
  month: string;
  monthLabel: string;
}) {
  return (
    <MonthlyCloseDisclosure
      defaultOpen={close.currentStep !== null}
      summary={<p role="status">{describeCloseProgress(close, monthLabel)}</p>}
    >
      <ol
        aria-label={`Monthly close steps for ${monthLabel}`}
        className="divide-y divide-current/15"
      >
        {close.steps.map((step) => (
          <MonthlyCloseStepItem key={step.id} step={step} month={month} monthLabel={monthLabel} />
        ))}
      </ol>
    </MonthlyCloseDisclosure>
  );
}
