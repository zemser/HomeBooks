import { GoogleMark } from "@/components/auth/google-mark";
import { Button } from "@/components/ui/button";
import { signInWithGoogleAction } from "@/features/auth/actions";

type GoogleContinueFormProps = {
  from: "sign-in" | "sign-up";
  next?: string;
};

export function GoogleContinueForm({
  from,
  next = "/",
}: GoogleContinueFormProps) {
  return (
    <form action={signInWithGoogleAction}>
      <input name="from" type="hidden" value={from} />
      <input name="next" type="hidden" value={next} />
      <Button
        className="w-full"
        data-auth-autofocus="google"
        type="submit"
        variant="secondary"
      >
        <GoogleMark />
        Continue with Google
      </Button>
    </form>
  );
}
