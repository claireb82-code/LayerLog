"use client";

import { useActionState } from "react";
import { loginAction } from "@/app/actions";
import { Button, ErrorNote } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1">
        Email
        <input name="email" defaultValue={state?.values?.email} type="email" autoComplete="username" inputMode="email" autoCapitalize="none" required />
      </label>
      <label className="flex flex-col gap-1">
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {state?.error && <ErrorNote>{state.error}</ErrorNote>}
      <Button type="submit" disabled={pending} className="w-full">{pending ? "Signing in…" : "Sign in"}</Button>
      <p className="text-center text-xs text-slate-500">Forgot your password? Ask whoever invited you to reset it.</p>
    </form>
  );
}
