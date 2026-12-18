"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/app/actions";
import { Button, ErrorNote } from "@/components/ui";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, null);
  return (
    <form action={action} className="mt-3 grid gap-3 sm:grid-cols-3">
      <label className="flex flex-col gap-1">Current<input name="current" type="password" autoComplete="current-password" required /></label>
      <label className="flex flex-col gap-1">New<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
      <label className="flex flex-col gap-1">Confirm new<input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
      {state?.error && <div className="sm:col-span-3"><ErrorNote>{state.error}</ErrorNote></div>}
      {state?.ok && <p className="text-sm text-emerald-800 sm:col-span-3">{state.ok}</p>}
      <Button type="submit" disabled={pending} className="sm:col-span-3 sm:justify-self-start">{pending ? "Saving…" : "Change password"}</Button>
    </form>
  );
}
