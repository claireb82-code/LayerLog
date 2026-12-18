"use client";

import { useActionState } from "react";
import { signupAction } from "@/app/actions";
import { Button, ErrorNote } from "@/components/ui";

export function SignupForm() {
  const [state, action, pending] = useActionState(signupAction, null);
  return (
    <form action={action} className="space-y-3">
      <label className="flex flex-col gap-1">
        Name <span className="text-xs font-normal text-slate-500">(optional)</span>
        <input name="name" defaultValue={state?.values?.name} autoComplete="given-name" maxLength={60} />
      </label>
      <label className="flex flex-col gap-1">
        Email
        <input name="email" defaultValue={state?.values?.email} type="email" autoComplete="username" inputMode="email" autoCapitalize="none" required />
      </label>
      <label className="flex flex-col gap-1">
        Password
        <input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      <label className="flex flex-col gap-1">
        Confirm password
        <input name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      <label className="flex flex-col gap-1">
        Invite code
        <input name="invite" defaultValue={state?.values?.invite} autoComplete="off" autoCapitalize="none" required />
      </label>
      {state?.error && <ErrorNote>{state.error}</ErrorNote>}
      <Button type="submit" disabled={pending} className="w-full">{pending ? "Creating…" : "Create account"}</Button>
    </form>
  );
}
