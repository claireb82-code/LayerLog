import { redirect } from "next/navigation";
import { Nav } from "@/components/Nav";
import { isAuthenticated } from "@/lib/auth/server";

// Everything behind the passcode reads live data; never prerender.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Second line of defence after the proxy.
  if (!(await isAuthenticated())) redirect("/login");
  return (
    <>
      <Nav />
      <main className="mx-auto w-full max-w-4xl px-4 pb-28 pt-4 md:pb-10 md:pt-6">{children}</main>
    </>
  );
}
