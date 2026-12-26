"use client";

import { AlertTriangle } from "lucide-react";

import { Button, ButtonLink, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PRODUCT_NAME } from "@/lib/brand";

type AppErrorStateProps = {
  digest?: string;
  homeHref?: string;
  onRetry?: () => void;
  onReset?: () => void;
  showSettingsLink?: boolean;
  title?: string;
  useNativeLinks?: boolean;
};

export function AppErrorState({
  digest,
  homeHref = "/",
  onRetry,
  onReset,
  showSettingsLink = true,
  title = "Something got tangled up.",
  useNativeLinks = false,
}: AppErrorStateProps) {
  const handleRetry = onRetry ?? onReset;

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4 py-10 text-primary">
      <Card
        as="section"
        padding="lg"
        className="w-full max-w-lg space-y-5"
        aria-labelledby="app-error-title"
      >
        <div className="flex items-center gap-3">
          <span
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-status-warning-border bg-status-warning-bg text-status-warning"
            aria-hidden="true"
          >
            <AlertTriangle className="h-5 w-5" />
          </span>
          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-caption">
            {PRODUCT_NAME}
          </span>
        </div>

        <div className="space-y-2">
          <h1
            id="app-error-title"
            className="text-2xl font-semibold leading-tight tracking-[-0.025em] text-primary sm:text-[1.75rem]"
          >
            {title}
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            The workspace did not finish loading. Try again, or head back to the
            app home and reopen the page from there.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          {handleRetry ? (
            <Button type="button" onClick={handleRetry}>
              Try again
            </Button>
          ) : null}
          {useNativeLinks ? (
            <a
              href={homeHref}
              className={buttonVariants({ variant: "secondary" })}
            >
              Go to Home
            </a>
          ) : (
            <ButtonLink variant="secondary" href={homeHref}>
              Back to app home
            </ButtonLink>
          )}
          {showSettingsLink ? (
            useNativeLinks ? (
              <a
                href="/settings"
                className={buttonVariants({ variant: "secondary" })}
              >
                Open settings
              </a>
            ) : (
              <ButtonLink variant="secondary" href="/settings">
                Open settings
              </ButtonLink>
            )
          ) : null}
        </div>

        {digest ? (
          <p className="border-t border-default pt-4 font-mono text-xs text-caption">
            Error ID: {digest}
          </p>
        ) : null}
      </Card>
    </main>
  );
}
