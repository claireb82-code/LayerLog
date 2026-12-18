import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { getCurrentUser } from "@/lib/auth/server";
import { SignupForm } from "./SignupForm";

export const metadata = { title: "Create account · Layer Log" };
export const dynamic = "force-dynamic";

export default async function SignupPage() {
  if (await getCurrentUser()) redirect("/log");
  const open = Boolean(process.env.INVITE_CODE);
  return (
    <AuthShell title="Create an account" subtitle="You'll need the invite code you were given.">
      {open ? <SignupForm /> : <p className="text-sm text-slate-700">Sign-up is closed right now.</p>}
      <p className="mt-5 text-center text-sm text-slate-600">
        Already have an account? <Link href="/login" className="font-semibold text-sky-800 underline">Sign in</Link>
      </p>
    </AuthShell>
  );
}
