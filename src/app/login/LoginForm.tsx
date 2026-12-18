"use client";

import { useActionState } from "react";
import { loginAction } from "@/app/actions";
import { Button, ErrorNote } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="passcode" className="block">Passcode</label>
      <input id="passcode" name="passcode" type="password" autoComplete="current-password" autoFocus required className="w-full" />
      {state?.error && <ErrorNote>{state.error}</ErrorNote>}
      <Button type="submit" disabled={pending} className="w-full">{pending ? "Checking…" : "Sign in"}</Button>
    </form>
  );
}
