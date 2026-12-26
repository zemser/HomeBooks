"use client";

import { useEffect } from "react";

import { AppErrorState } from "@/components/app-shell/app-error-state";
import { PRODUCT_NAME } from "@/lib/brand";

import "./globals.css";

export default function GlobalError({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <AppErrorState
          digest={error.digest}
          onRetry={() => (retry ? retry() : reset())}
          showSettingsLink={false}
          title={`${PRODUCT_NAME} could not load.`}
          useNativeLinks
        />
      </body>
    </html>
  );
}
