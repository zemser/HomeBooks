import { AuthAutofocus } from "@/components/auth/auth-autofocus";
import { BrandMark } from "@/components/brand/brand-mark";
import { Card } from "@/components/ui/card";
import { StatusBanner } from "@/components/ui/status-banner";
import { PRODUCT_NAME } from "@/lib/brand";

type AuthScreenProps = {
  children: React.ReactNode;
  description: string;
  error?: string;
  footer: React.ReactNode;
  testId: string;
  title: string;
  trustLine: string;
};

export function AuthScreen({
  children,
  description,
  error,
  footer,
  testId,
  title,
  trustLine,
}: AuthScreenProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10 sm:py-16">
      <div className="mb-7 flex items-center gap-3">
        <BrandMark />
        <div className="space-y-0.5">
          <p className="text-base font-semibold tracking-[-0.02em] text-primary">
            {PRODUCT_NAME}
          </p>
          <p className="text-xs text-muted">
            Private household money, for the people who live here.
          </p>
        </div>
      </div>

      <Card
        className="w-full max-w-[420px] space-y-5"
        data-testid={testId}
        padding="lg"
        variant="default"
      >
        <AuthAutofocus target={error ? "email" : "google"} />

        {error ? <StatusBanner tone="negative">{error}</StatusBanner> : null}

        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-primary">
            {title}
          </h1>
          <p className="text-sm text-muted">{description}</p>
        </div>

        {children}

        <div className="space-y-2 border-t border-default pt-4 text-center">
          <p className="text-center text-xs text-caption">{trustLine}</p>
          <div className="text-center text-sm text-muted">{footer}</div>
        </div>
      </Card>
    </main>
  );
}
