"use client";

import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { MonthCloseAmountPopover } from "@/components/home/month-close-amount-popover";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoneyDisplay } from "@/features/expenses/presentation";
import type { RecurringRuleLine, RecurringRuleLineStatus } from "@/features/home/types";

export type MonthCloseRecurringLineProps = Omit<RecurringRuleLine, "ownerName"> & {
  month: string;
  monthLabel: string;
  ownerName: string | null;
};

type LineState = Pick<RecurringRuleLine, "status" | "enteredAmount">;
type LineAction = "skip" | "enter-amount" | "status";

const STATUS_BADGE: Record<RecurringRuleLineStatus, { label: string; tone: BadgeTone }> = {
  waiting: { label: "Waiting", tone: "warning" },
  due: { label: "Due", tone: "neutral" },
  skipped: { label: "Skipped", tone: "neutral" },
  entered: { label: "Entered", tone: "neutral" },
};

const TOUCH_TARGET = "h-11 sm:h-8";

function describeStatus({ status }: LineState, amountVaries: boolean) {
  switch (status) {
    case "waiting":
      return amountVaries ? "Enter this month's amount" : "Not added for this month";
    case "due":
      return amountVaries ? "Enter the amount when it's known" : "Added when you open Recurring";
    case "skipped":
      return "Not counted this month";
    case "entered":
      return null;
  }
}

async function sendLineRequest(url: string, method: "POST" | "DELETE", body: Record<string, unknown>) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "Could not update the monthly close.");
  }
}

export function MonthCloseRecurringLine(props: MonthCloseRecurringLineProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const rowRef = useRef<HTMLLIElement>(null);
  const requestInFlight = useRef(false);
  const [state, setOptimisticState] = useOptimistic<LineState>({
    status: props.status,
    enteredAmount: props.enteredAmount,
  });
  const [pendingFocus, setPendingFocus] = useState<LineAction[] | null>(null);
  const accessibleName = props.ownerName ? `${props.title} (${props.ownerName})` : props.title;
  const visibleName = props.ownerName ? `${props.title} · ${props.ownerName}` : props.title;
  const badge = STATUS_BADGE[state.status];
  const isSkipped = state.status === "skipped";
  const statusDetail = describeStatus(state, props.amountVaries);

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

  function runAction(nextState: LineState, focusAfter: LineAction[], request: () => Promise<void>) {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setPendingFocus(focusAfter);
    startTransition(async () => {
      setOptimisticState(nextState);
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

  function toggleSkip() {
    const skipSubject = { month: props.month, subjectType: "recurring_rule", subjectId: props.ruleId };
    runAction(
      { ...state, status: isSkipped ? "waiting" : "skipped" },
      ["skip"],
      () => sendLineRequest("/api/month-close", isSkipped ? "DELETE" : "POST", skipSubject),
    );
  }

  function saveAmount(amount: string) {
    runAction(
      { status: "entered", enteredAmount: amount },
      ["status"],
      () => sendLineRequest(`/api/recurring/${props.ruleId}/amounts`, "POST", { month: props.month, amount }),
    );
  }

  const canEnterAmount = props.amountVaries && (state.status === "waiting" || state.status === "due");

  return (
    <li
      ref={rowRef}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 last:pb-0"
      data-rule-id={props.ruleId}
      data-line-status={state.status}
    >
      <div className="min-w-0 flex-[1_1_14rem]">
        <p className="font-medium"><span dir="auto">{visibleName}</span></p>
        <p
          tabIndex={-1}
          data-line-action="status"
          className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/40"
        >
          <Badge tone={badge.tone} size="sm">{badge.label}</Badge>{" "}
          {state.enteredAmount ? (
            <span dir="ltr" className="tabular-nums lining-nums">
              {formatMoneyDisplay(state.enteredAmount, props.currency)}
            </span>
          ) : (
            <span>{statusDetail}</span>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {canEnterAmount ? (
          <MonthCloseAmountPopover
            accessibleName={accessibleName}
            monthLabel={props.monthLabel}
            currency={props.currency}
            suggestedAmount={props.suggestedAmount}
            triggerClassName="h-11 px-3 py-0 text-xs sm:h-8"
            onSave={saveAmount}
          />
        ) : null}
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
      </div>
    </li>
  );
}
