"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";

import { MonthStepper } from "@/components/ui/month-stepper";

export type HomeMonthStepperProps = {
  value: string;
  max?: string;
  className?: string;
};

export function HomeMonthStepper({
  value,
  max,
  className,
}: HomeMonthStepperProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [optimisticMonth, setOptimisticMonth] = useOptimistic(value);

  return (
    <MonthStepper
      label="Selected month"
      value={optimisticMonth}
      max={max}
      isPending={isPending}
      className={className}
      onChange={(nextMonth) => {
        if (!nextMonth || nextMonth === optimisticMonth) return;
        startTransition(() => {
          setOptimisticMonth(nextMonth);
          router.push(`/?month=${encodeURIComponent(nextMonth)}`, {
            scroll: false,
          });
        });
      }}
    />
  );
}
