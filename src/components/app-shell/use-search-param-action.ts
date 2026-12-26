"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent } from "react";

function removeSearchParamFromUrl(params: URLSearchParams, name: string) {
  params.delete(name);
  const query = params.toString();
  window.history.replaceState(
    null,
    "",
    `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
  );
}

// The sheet restores focus to whatever was focused when it opened, so the
// page heading is focused first to avoid returning focus to the menu trigger.
function focusPageHeading() {
  document
    .querySelector<HTMLElement>(".app-main-scroll h1")
    ?.focus({ preventScroll: true });
}

export function useSearchParamAction(
  name: string,
  value: string,
  action: () => void,
) {
  const searchParams = useSearchParams();
  const isRequested = searchParams.get(name) === value;

  const consumeRequest = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get(name) !== value) return;
    removeSearchParamFromUrl(params, name);
    focusPageHeading();
    action();
  });

  useEffect(() => {
    if (isRequested) consumeRequest();
  }, [isRequested]);
}
