"use client";

import { MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";
import { Dialog, DialogTrigger } from "react-aria-components/Dialog";
import { toast } from "sonner";

import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenuPopover, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import type { AccountExpectationStatus } from "@/features/month-close/expectations";
import { formatReportMonthLabel } from "@/features/reporting/presentation";
import { addMonths, monthKey } from "@/lib/dates/months";

export type MonthCloseLineStatus = AccountExpectationStatus | "not_expected";

export type MonthCloseAccountLineProps = {
  month: string;
  currentMonth: string;
  accountId: string;
  displayName: string;
  ownerName: string | null;
  status: MonthCloseLineStatus;
  transactionCount: number;
  lastTransactionLabel: string | null;
  lastTransactionMonth: string | null;
  expectedUntilMonth: string | null;
};

type LineState = Pick<MonthCloseAccountLineProps, "status" | "expectedUntilMonth">;
type LineAction = "skip" | "expect-again" | "menu";

const STATUS_BADGE: Record<MonthCloseLineStatus, { label: string; tone: BadgeTone }> = {
  received: { label: "Received", tone: "neutral" },
  skipped: { label: "Skipped", tone: "neutral" },
  due: { label: "Due", tone: "warning" },
  upcoming: { label: "Upcoming", tone: "neutral" },
  waiting: { label: "Waiting", tone: "warning" },
  not_expected: { label: "Not expected", tone: "neutral" },
};

const TOUCH_TARGET = "h-11 sm:h-8";

function shiftMonth(month: string, delta: number) {
  return monthKey(addMonths(new Date(`${month}T00:00:00.000Z`), delta));
}

function listStopMonths(lastTransactionMonth: string | null, currentMonth: string) {
  const months: string[] = [];
  const start = lastTransactionMonth ? shiftMonth(lastTransactionMonth, 1) : currentMonth;
  for (let cursor = start; cursor <= currentMonth; cursor = shiftMonth(cursor, 1)) {
    months.push(cursor);
  }
  return months;
}

function describeStatus(
  { status, expectedUntilMonth }: LineState,
  { month, transactionCount, lastTransactionLabel }: Pick<MonthCloseAccountLineProps, "month" | "transactionCount" | "lastTransactionLabel">,
) {
  const statusDetail = {
    received: `${transactionCount} transaction${transactionCount === 1 ? "" : "s"}`,
    skipped: "No transactions this month",
    due: "this month",
    upcoming: `Expected once ${formatReportMonthLabel(month)} begins`,
    waiting: lastTransactionLabel ? `Last transaction ${lastTransactionLabel}` : "No transactions this month",
    not_expected: expectedUntilMonth ? `from ${formatReportMonthLabel(shiftMonth(expectedUntilMonth, 1))}` : "",
  }[status];
  if (status === "not_expected" || !expectedUntilMonth) {
    return statusDetail;
  }
  return `${statusDetail} · Expected through ${formatReportMonthLabel(expectedUntilMonth)}`;
}

async function sendMonthCloseRequest(method: "POST" | "DELETE" | "PATCH", body: Record<string, unknown>) {
  const response = await fetch("/api/month-close", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "Could not update the monthly close.");
  }
}

export function MonthCloseAccountLine(props: MonthCloseAccountLineProps) {
  const router = useRouter();
  const selectId = useId();
  const [isPending, startTransition] = useTransition();
  const rowRef = useRef<HTMLLIElement>(null);
  const requestInFlight = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [stopFromMonth, setStopFromMonth] = useState(props.currentMonth);
  const [state, setOptimisticState] = useOptimistic<LineState>({
    status: props.status,
    expectedUntilMonth: props.expectedUntilMonth,
  });
  const [pendingFocus, setPendingFocus] = useState<LineAction[] | null>(null);
  const accessibleName = props.ownerName ? `${props.displayName} (${props.ownerName})` : props.displayName;
  const visibleName = props.ownerName ? `${props.displayName} · ${props.ownerName}` : props.displayName;
  const badge = STATUS_BADGE[state.status];
  const unskippedStatus: MonthCloseLineStatus = props.month > props.currentMonth
    ? "upcoming"
    : props.month === props.currentMonth ? "due" : "waiting";
  const stopMonths = listStopMonths(props.lastTransactionMonth, props.currentMonth);

  useEffect(() => {
    if (!pendingFocus) return;
    const frame = requestAnimationFrame(() => {
      const target = pendingFocus
        .map((action) => rowRef.current?.querySelector<HTMLElement>(`[data-line-action="${action}"]`))
        .find(Boolean);
      target?.focus();
      if (target || !isPending) {
        setPendingFocus(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  });

  function runAction(nextState: LineState | null, focusAfter: LineAction[], request: () => Promise<void>) {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setPendingFocus(focusAfter);
    startTransition(async () => {
      if (nextState) setOptimisticState(nextState);
      try {
        await request();
        startTransition(() => router.refresh());
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not update the monthly close.");
      } finally {
        requestInFlight.current = false;
      }
    });
  }

  const skipSubject = { month: props.month, subjectType: "account", subjectId: props.accountId };
  const isSkipped = state.status === "skipped";
  const isOutstanding = state.status === "waiting" || state.status === "due";

  function toggleSkip() {
    runAction(
      { ...state, status: isSkipped ? unskippedStatus : "skipped" },
      ["skip", "menu", "expect-again"],
      () => sendMonthCloseRequest(isSkipped ? "DELETE" : "POST", skipSubject),
    );
  }

  function expectAgain() {
    runAction(
      state.status === "not_expected" ? null : { ...state, expectedUntilMonth: null },
      ["menu", "skip"],
      () => sendMonthCloseRequest("PATCH", { accountId: props.accountId, expected: true }),
    );
  }

  function submitStopExpecting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMenuOpen(false);
    const nextExpectedUntil = shiftMonth(stopFromMonth, -1);
    const nextStatus: MonthCloseLineStatus = props.month >= stopFromMonth ? "not_expected" : state.status;
    runAction(
      { status: nextStatus, expectedUntilMonth: nextExpectedUntil },
      ["expect-again"],
      () => sendMonthCloseRequest("PATCH", { accountId: props.accountId, expected: false, stopFromMonth }),
    );
  }

  return (
    <li
      ref={rowRef}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 last:pb-0"
      data-account-id={props.accountId}
      data-line-status={state.status}
    >
      <div className="min-w-0 flex-[1_1_14rem]">
        <p dir="auto" className="font-medium">{visibleName}</p>
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <Badge tone={badge.tone} size="sm">{badge.label}</Badge>{" "}
          <span>{describeStatus(state, props)}</span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {isOutstanding || isSkipped ? (
          <Button
            variant="secondary"
            size="sm"
            className={TOUCH_TARGET}
            data-line-action="skip"
            aria-label={isSkipped ? `Undo skip for ${accessibleName}` : `Skip ${accessibleName} this month`}
            onClick={toggleSkip}
          >
            {isSkipped ? "Undo" : "Skip"}
          </Button>
        ) : null}
        {state.expectedUntilMonth ? (
          <Button
            variant="secondary"
            size="sm"
            className={TOUCH_TARGET}
            data-line-action="expect-again"
            aria-label={`Expect again: ${accessibleName}`}
            onClick={expectAgain}
          >
            Expect again
          </Button>
        ) : stopMonths.length === 0 ? null : (
          <DialogTrigger
            isOpen={menuOpen}
            onOpenChange={(open) => {
              setMenuOpen(open);
              if (open) setStopFromMonth(props.currentMonth);
            }}
          >
            <DropdownMenuTrigger
              aria-label={`More actions for ${accessibleName}`}
              className="h-11 w-11 p-0 sm:h-8 sm:w-8"
              data-line-action="menu"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuPopover className="w-72 max-w-[calc(100vw-2rem)] p-3">
              <Dialog aria-label={`Actions for ${accessibleName}`} className="outline-none">
                <form onSubmit={submitStopExpecting} className="grid gap-3">
                  <Field>
                    <FieldLabel htmlFor={selectId}>Stop expecting from…</FieldLabel>
                    <select
                      id={selectId}
                      autoFocus
                      value={stopFromMonth}
                      onChange={(event) => setStopFromMonth(event.target.value)}
                      className="h-11 w-full rounded-md border border-border-default bg-bg-surface px-2.5 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40 sm:h-9"
                    >
                      {stopMonths.map((optionMonth) => (
                        <option key={optionMonth} value={optionMonth}>
                          {formatReportMonthLabel(optionMonth)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className={TOUCH_TARGET}
                      onClick={() => setMenuOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" variant="primary" size="sm" className={TOUCH_TARGET}>
                      Stop expecting
                    </Button>
                  </div>
                </form>
              </Dialog>
            </DropdownMenuPopover>
          </DialogTrigger>
        )}
      </div>
    </li>
  );
}
