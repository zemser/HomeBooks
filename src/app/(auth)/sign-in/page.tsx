import Link from "next/link";
import { Suspense } from "react";

import { AuthScreen } from "@/components/auth/auth-screen";
import { GoogleContinueForm } from "@/components/auth/google-continue-form";
import { PasswordField } from "@/components/auth/password-field";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { signInWithPasswordAction } from "@/features/auth/actions";

type SignInPageProps = {
  searchParams?: Promise<{
    error?: string;
    next?: string;
  }>;
};

async function SignInForm({ searchParams }: SignInPageProps) {
  const params = await searchParams;
  const error = params?.error;
  const next = params?.next ?? "/";

  return (
    <AuthScreen
      description="Continue to manage shared household money."
      error={error}
      footer={
        <p>
          Need first-time access?{" "}
          <Link
            className="font-medium text-accent-primary underline-offset-4 hover:text-accent-hover hover:underline"
            href="/sign-up"
          >
            Create the first account
          </Link>
        </p>
      }
      testId="sign-in-shell"
      title="Welcome back"
      trustLine="Sign in with Google or your email and password."
    >
      <GoogleContinueForm from="sign-in" next={next} />

      <div
        className="flex items-center gap-3 text-xs uppercase tracking-wider text-caption"
        role="separator"
      >
        <span aria-hidden="true" className="h-px flex-1 bg-default" />
        <span>or</span>
        <span aria-hidden="true" className="h-px flex-1 bg-default" />
      </div>

      <form
        action={signInWithPasswordAction}
        className="space-y-4"
        id="sign-in"
        name="sign-in"
      >
        <input name="next" type="hidden" value={next} />
        <Field>
          <FieldLabel htmlFor="sign-in-email">Email</FieldLabel>
          <Input
            autoCapitalize="none"
            autoComplete="username"
            autoCorrect="off"
            id="sign-in-email"
            name="email"
            required
            spellCheck={false}
            type="email"
          />
        </Field>
        <PasswordField autoComplete="current-password" />
        <Button className="w-full" type="submit">
          Sign in with email
        </Button>
      </form>
    </AuthScreen>
  );
}

function SignInFallback() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10 sm:py-16">
      <div className="mb-7 flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-lg" />
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-52" />
        </div>
      </div>
      <Card
        aria-busy="true"
        aria-label="Loading sign-in"
        className="w-full max-w-[420px] space-y-5"
        padding="lg"
      >
        <div className="space-y-2">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-4 w-60" />
        </div>
        <Skeleton className="h-10 w-full rounded-lg" />
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-12" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </Card>
    </main>
  );
}

export default function SignInPage({ searchParams }: SignInPageProps) {
  return (
    <Suspense fallback={<SignInFallback />}>
      <SignInForm searchParams={searchParams} />
    </Suspense>
  );
}
