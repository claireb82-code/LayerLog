import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { COMFORT_LABEL, type Comfort } from "@/lib/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Card({ className, ...p }: ComponentProps<"section">) {
  return <section className={cx("rounded-2xl border border-slate-200 bg-white p-4 shadow-sm", className)} {...p} />;
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

const btn = {
  primary: "bg-sky-800 text-white hover:bg-sky-900 disabled:bg-slate-400",
  secondary: "border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:text-slate-400",
  danger: "border border-red-300 bg-white text-red-700 hover:bg-red-50",
  ghost: "text-sky-800 hover:bg-sky-50",
};
export type ButtonVariant = keyof typeof btn;
export const buttonClass = (v: ButtonVariant = "primary", extra?: string) =>
  cx("inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition", btn[v], extra);

export function Button({ variant = "primary", className, ...p }: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return <button className={buttonClass(variant, className)} {...p} />;
}

export function LinkButton({ variant = "primary", className, ...p }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={buttonClass(variant, className)} {...p} />;
}

/**
 * Diverging palette, cold (blue) → neutral gray → warm (red). Also used by the charts.
 * Checked with the dataviz validator: CVD/normal separation pass; the two light steps sit
 * under 3:1 on white, so charts always ship a legend, a 2px surface ring and a table view.
 */
export const COMFORT_COLOR: Record<Comfort, string> = {
  much_too_cold: "#1d4ed8",
  slightly_cold: "#60a5fa",
  just_right: "#737373",
  slightly_warm: "#f87171",
  much_too_warm: "#b91c1c",
};

export function ComfortBadge({ comfort }: { comfort: Comfort }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: COMFORT_COLOR[comfort] }} />
      {COMFORT_LABEL[comfort]}
    </span>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{children}</p>;
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-slate-500 tabular-nums">{sub}</div>}
    </div>
  );
}
