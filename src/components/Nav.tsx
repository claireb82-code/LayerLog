"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

const TABS = [
  { href: "/log", label: "Log", icon: "M12 5v14M5 12h14" },
  { href: "/history", label: "History", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/insights", label: "Insights", icon: "M5 19V9m7 10V5m7 14v-7" },
  { href: "/predict", label: "Predict", icon: "M3 17l6-6 4 4 8-8M14 7h7v7" },
  { href: "/settings", label: "More", icon: "M5 12h.01M12 12h.01M19 12h.01" },
];

export function Nav() {
  const path = usePathname();
  const active = (href: string) =>
    path === href ||
    path.startsWith(href + "/") ||
    (href === "/history" && path.startsWith("/entries")) ||
    (href === "/settings" && path.startsWith("/resorts"));
  return (
    <>
      <header className="sticky top-0 z-20 hidden border-b border-slate-200 bg-white/90 backdrop-blur md:block">
        <nav className="mx-auto flex max-w-4xl items-center gap-1 px-4 py-2">
          <Link href="/log" className="mr-4 font-semibold text-sky-900">Layer Log</Link>
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} className={cx("rounded-lg px-3 py-2 text-sm font-medium", active(t.href) ? "bg-sky-100 text-sky-900" : "text-slate-600 hover:bg-slate-100")}>
              {t.label === "More" ? "Settings" : t.label}
            </Link>
          ))}
        </nav>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="grid grid-cols-5">
          {TABS.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className={cx("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active(t.href) ? "text-sky-800" : "text-slate-500")}>
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={t.icon} />
                </svg>
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
