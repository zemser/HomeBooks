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
import { signUpWithPasswordAction } from "@/features/auth/actions";
import { PASSWORD_HINT, PASSWORD_PATTERN } from "@/features/auth/password";

type SignUpPageProps = {
  searchParams?: Promise<{
    error?: string;
  }>;
};

async function SignUpForm({ searchParams }: SignUpPageProps) {
  const params = await searchParams;
  const error = params?.error;

  return (
    <AuthScreen
      description="Create the first account for this private workspace."
      error={error}
      footer={
        <p>
          Already have access?{" "}
          <Link
            className="font-medium text-accent-primary underline-offset-4 hover:text-accent-hover hover:underline"
            href="/sign-in"
          >
            Sign in
          </Link>
        </p>
      }
      testId="sign-up-shell"
      title="Set up this household"
      trustLine="Continue with Google or create an account with your email and password."
    >
      <GoogleContinueForm from="sign-up" next="/onboarding" />

      <div
        className="flex items-center gap-3 text-xs uppercase tracking-wider text-caption"
        role="separator"
      >
        <span aria-hidden="true" className="h-px flex-1 bg-default" />
        <span>or</span>
        <span aria-hidden="true" className="h-px flex-1 bg-default" />
      </div>

      <form
        action={signUpWithPasswordAction}
        className="space-y-4"
        id="sign-up"
        name="sign-up"
      >
        <Field>
          <FieldLabel htmlFor="sign-up-email">Email</FieldLabel>
          <Input
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect="off"
            id="sign-up-email"
            name="email"
            required
            spellCheck={false}
            type="email"
          />
        </Field>
        <PasswordField
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          minLength={10}
          pattern={PASSWORD_PATTERN}
          title={PASSWORD_HINT}
        />
        <Button className="w-full" type="submit">
          Create household
        </Button>
      </form>
    </AuthScreen>
  );
}

function SignUpFallback() {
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
        aria-label="Loading account setup"
        className="w-full max-w-[420px] space-y-5"
        padding="lg"
      >
        <div className="space-y-2">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-64" />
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
            <Skeleton className="h-3 w-4/5" />
          </div>
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </Card>
    </main>
  );
}

export default function SignUpPage({ searchParams }: SignUpPageProps) {
  return (
    <Suspense fallback={<SignUpFallback />}>
      <SignUpForm searchParams={searchParams} />
    </Suspense>
  );
}
