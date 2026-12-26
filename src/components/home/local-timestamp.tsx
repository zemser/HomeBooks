"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function formatTimestamp(iso: string, useLocalTimeZone: boolean) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    ...(useLocalTimeZone ? {} : { timeZone: "UTC" }),
  }).format(date);
}

export type LocalTimestampProps = {
  iso: string;
  className?: string;
};

export function LocalTimestamp({ iso, className }: LocalTimestampProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  return (
    <time
      dateTime={iso}
      suppressHydrationWarning
      dir="ltr"
      className={className}
    >
      {formatTimestamp(iso, isClient)}
    </time>
  );
}
