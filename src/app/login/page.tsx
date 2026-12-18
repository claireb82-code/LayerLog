import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { getCurrentUser } from "@/lib/auth/server";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in · Layer Log" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/log");
  const { next } = await searchParams;
  return (
    <AuthShell title="Sign in" subtitle="What to wear on the mountain.">
      <LoginForm next={next ?? "/log"} />
      {process.env.INVITE_CODE && (
        <p className="mt-5 text-center text-sm text-slate-600">
          Got an invite code? <Link href="/signup" className="font-semibold text-sky-800 underline">Create an account</Link>
        </p>
      )}
    </AuthShell>
  );
}
