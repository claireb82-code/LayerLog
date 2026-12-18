import { redirect } from "next/navigation";
import { authEnabled } from "@/lib/auth/session";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in · Layer Log" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!authEnabled()) redirect("/log");
  const { next } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-sky-900 to-sky-700 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <h1 className="text-2xl font-semibold tracking-tight">Layer Log</h1>
        <p className="mb-5 mt-1 text-sm text-slate-500">What to wear on the mountain.</p>
        <LoginForm next={next ?? "/log"} />
      </div>
    </main>
  );
}
