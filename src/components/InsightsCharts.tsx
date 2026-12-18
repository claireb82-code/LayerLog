"use client";

import { useRouter } from "next/navigation";
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { COMFORTS, COMFORT_LABEL, type Comfort } from "@/lib/types";
import { COMFORT_COLOR } from "./ui";

export interface Point {
  id: string;
  date: string;
  resort: string;
  comfort: Comfort;
  warmth: number;
  apparent: number | null;
  wind: number | null;
}

export function ComfortLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700" aria-label="Comfort legend">
      {COMFORTS.map((c) => (
        <li key={c} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: COMFORT_COLOR[c] }} />
          {COMFORT_LABEL[c]}
        </li>
      ))}
    </ul>
  );
}

function Tip({ active, payload }: TooltipContentProps) {
  const p = active ? (payload?.[0]?.payload as Point | undefined) : undefined;
  if (!p) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <div className="font-semibold text-slate-900">{p.date} · {p.resort}</div>
      <div className="mt-1 flex items-center gap-1.5 text-slate-700">
        <span className="h-2 w-2 rounded-full" style={{ background: COMFORT_COLOR[p.comfort] }} />
        {COMFORT_LABEL[p.comfort]}
      </div>
      <div className="mt-1 tabular-nums text-slate-700">
        Warmth {p.warmth} · feels {p.apparent?.toFixed(1)} °C · wind {p.wind?.toFixed(0)} km/h
      </div>
    </div>
  );
}

export function WarmthScatter({ points, x, xLabel }: { points: Point[]; x: "apparent" | "wind"; xLabel: string }) {
  const router = useRouter();
  const data = points.filter((p) => p[x] !== null);
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <ScatterChart margin={{ top: 8, right: 12, bottom: 24, left: 0 }}>
          <CartesianGrid stroke="#e5e7eb" strokeDasharray="0" vertical={false} />
          <XAxis
            type="number"
            dataKey={x}
            name={xLabel}
            tick={{ fontSize: 11, fill: "#64748b" }}
            tickLine={false}
            axisLine={{ stroke: "#cbd5e1" }}
            domain={["auto", "auto"]}
            allowDecimals={false}
            label={{ value: xLabel, position: "insideBottom", offset: -14, fontSize: 11, fill: "#475569" }}
          />
          <YAxis
            type="number"
            dataKey="warmth"
            name="Warmth score"
            width={36}
            tick={{ fontSize: 11, fill: "#64748b" }}
            tickLine={false}
            axisLine={false}
            domain={["auto", "auto"]}
            allowDecimals={false}
          />
          <Tooltip content={Tip} cursor={{ stroke: "#94a3b8", strokeDasharray: "3 3" }} />
          {COMFORTS.map((c) => (
            <Scatter
              key={c}
              name={COMFORT_LABEL[c]}
              data={data.filter((p) => p.comfort === c)}
              fill={COMFORT_COLOR[c]}
              stroke="#ffffff"
              strokeWidth={2}
              shape="circle"
              cursor="pointer"
              onClick={(d) => {
                const id = (d as unknown as { payload?: Point }).payload?.id;
                if (id) router.push(`/entries/${id}`);
              }}
            />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
