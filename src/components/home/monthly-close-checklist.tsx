import Link from "next/link";

import { MonthlyCloseDisclosure } from "@/components/home/monthly-close-disclosure";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type {
  MonthlyCloseStep,
  MonthlyCloseStepState,
  MonthlyCloseSteps,
} from "@/features/home/monthly-close";

const STEP_STATE_BADGE: Record<MonthlyCloseStepState, { label: string; tone: BadgeTone }> = {
  done: { label: "Done", tone: "positive" },
  current: { label: "Next", tone: "brand" },
  upcoming: { label: "Later", tone: "neutral" },
};

function describeCloseProgress({ steps, currentStep }: MonthlyCloseSteps) {
  if (!currentStep) {
    return `All ${steps.length} steps are done.`;
  }
  return `Step ${steps.indexOf(currentStep) + 1} of ${steps.length}: ${currentStep.label}.`;
}

function MonthlyCloseStepItem({ step }: { step: MonthlyCloseStep }) {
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
    </li>
  );
}

export function MonthlyCloseChecklist({
  close,
  monthLabel,
}: {
  close: MonthlyCloseSteps;
  monthLabel: string;
}) {
  return (
    <MonthlyCloseDisclosure
      defaultOpen={close.currentStep !== null}
      summary={<p role="status">{describeCloseProgress(close)}</p>}
    >
      <ol
        aria-label={`Monthly close steps for ${monthLabel}`}
        className="divide-y divide-current/15"
      >
        {close.steps.map((step) => (
          <MonthlyCloseStepItem key={step.id} step={step} />
        ))}
      </ol>
    </MonthlyCloseDisclosure>
  );
}
