"use client";

import { MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPopover,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AccountExpectationStatus } from "@/features/month-close/expectations";
import { formatReportMonthLabel } from "@/features/reporting/presentation";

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
  expectedUntilMonth: string | null;
};

type LineState = Pick<MonthCloseAccountLineProps, "status" | "expectedUntilMonth">;
type LineAction = "skip" | "expect-again" | "menu";

const STATUS_BADGE: Record<MonthCloseLineStatus, { label: string; tone: BadgeTone }> = {
  received: { label: "Received", tone: "neutral" },
  skipped: { label: "Skipped", tone: "neutral" },
  due: { label: "Due", tone: "neutral" },
  waiting: { label: "Waiting", tone: "warning" },
  not_expected: { label: "Not expected", tone: "neutral" },
};

const TOUCH_TARGET = "h-11 sm:h-8";

function lineStateKey({ status, expectedUntilMonth }: LineState) {
  return `${status}|${expectedUntilMonth}`;
}

function describeStatus(
  { status, expectedUntilMonth }: LineState,
  { transactionCount, lastTransactionLabel }: Pick<MonthCloseAccountLineProps, "transactionCount" | "lastTransactionLabel">,
) {
  const statusDetail = {
    received: `${transactionCount} transaction${transactionCount === 1 ? "" : "s"}`,
    skipped: "No transactions this month",
    due: "after month end",
    waiting: lastTransactionLabel ? `Last transaction ${lastTransactionLabel}` : "No transactions this month",
    not_expected: expectedUntilMonth ? `after ${formatReportMonthLabel(expectedUntilMonth)}` : "",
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
  const [refreshing, startTransition] = useTransition();
  const rowRef = useRef<HTMLLIElement>(null);
  const requestInFlight = useRef(false);
  const serverState: LineState = { status: props.status, expectedUntilMonth: props.expectedUntilMonth };
  const serverStateKey = lineStateKey(serverState);
  const [optimisticState, setOptimisticState] = useState<LineState | null>(null);
  const [renderedServerStateKey, setRenderedServerStateKey] = useState(serverStateKey);
  const [actionsInFlight, setActionsInFlight] = useState(0);
  const [pendingFocus, setPendingFocus] = useState<LineAction[] | null>(null);

  if (renderedServerStateKey !== serverStateKey) {
    setRenderedServerStateKey(serverStateKey);
    if (optimisticState && lineStateKey(optimisticState) === serverStateKey) {
      setOptimisticState(null);
    }
  } else if (optimisticState && actionsInFlight === 0 && !refreshing) {
    setOptimisticState(null);
  }

  const state = optimisticState ?? serverState;
  const accessibleName = props.ownerName ? `${props.displayName} (${props.ownerName})` : props.displayName;
  const visibleName = props.ownerName ? `${props.displayName} · ${props.ownerName}` : props.displayName;
  const badge = STATUS_BADGE[state.status];
  const unskippedStatus: MonthCloseLineStatus = props.month >= props.currentMonth ? "due" : "waiting";

  useEffect(() => {
    if (!pendingFocus) return;
    const frame = requestAnimationFrame(() => {
      const target = pendingFocus
        .map((action) => rowRef.current?.querySelector<HTMLElement>(`[data-line-action="${action}"]`))
        .find(Boolean);
      target?.focus();
      if (target || (!refreshing && !requestInFlight.current)) {
        setPendingFocus(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  });

  async function runAction(
    nextState: LineState | null,
    focusAfter: LineAction[],
    request: () => Promise<void>,
  ) {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setActionsInFlight((count) => count + 1);
    if (nextState) setOptimisticState(nextState);
    setPendingFocus(focusAfter);
    try {
      await request();
      startTransition(() => router.refresh());
    } catch (error) {
      setOptimisticState(null);
      setPendingFocus(null);
      toast.error(error instanceof Error ? error.message : "Could not update the monthly close.");
    } finally {
      requestInFlight.current = false;
      setActionsInFlight((count) => count - 1);
    }
  }

  const skipSubject = { month: props.month, subjectType: "account", subjectId: props.accountId };
  const setExpected = (expected: boolean) => () =>
    sendMonthCloseRequest("PATCH", { accountId: props.accountId, expected });
  const isSkipped = state.status === "skipped";
  const isWaitingPastMonth = state.status === "waiting" && props.month < props.currentMonth;

  function toggleSkip() {
    void runAction(
      { ...state, status: isSkipped ? unskippedStatus : "skipped" },
      ["skip"],
      () => sendMonthCloseRequest(isSkipped ? "DELETE" : "POST", skipSubject),
    );
  }

  function expectAgain() {
    void runAction(
      state.status === "not_expected" ? null : { ...state, expectedUntilMonth: null },
      ["menu", "skip"],
      setExpected(true),
    );
  }

  function stopExpecting() {
    void runAction({ ...state, expectedUntilMonth: props.currentMonth }, ["expect-again"], setExpected(false));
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
        {state.status === "waiting" || isSkipped ? (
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
        ) : isWaitingPastMonth ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`More actions for ${accessibleName}`}
              className="h-11 w-11 p-0 sm:h-8 sm:w-8"
              data-line-action="menu"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuPopover>
              <DropdownMenuContent
                aria-label={`Actions for ${accessibleName}`}
                onAction={stopExpecting}
              >
                <DropdownMenuItem id="stop-expecting" className="min-h-11 sm:min-h-0">
                  Stop expecting this card
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenuPopover>
          </DropdownMenu>
        )}
      </div>
    </li>
  );
}
