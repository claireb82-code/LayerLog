import { requireUser } from "@/lib/auth/server";
import { FilterBar } from "@/components/FilterBar";
import { ComfortLegend, WarmthScatter, type Point } from "@/components/InsightsCharts";
import { Card, ComfortBadge, LinkButton, PageHeader } from "@/components/ui";
import { getSettings, listEntries, listResorts } from "@/lib/db/repo";
import { applyFilter, filterDefs } from "@/lib/filters";
import { ACTIVITIES, ACTIVITY_LABEL, COMFORTS, type Activity, type LogEntry } from "@/lib/types";

export const metadata = { title: "Insights · Layer Log" };

function toPoints(entries: LogEntry[]): Point[] {
  return entries
    .filter((e) => e.weather.summary)
    .map((e) => ({
      id: e.id,
      date: e.date,
      resort: e.resort.name,
      comfort: e.comfort,
      warmth: e.warmthScore,
      apparent: e.weather.summary!.apparentAvg,
      wind: e.weather.summary!.windMax,
    }));
}

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ resort?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const [all, resorts, settings] = await Promise.all([listEntries(me.id), listResorts(), getSettings(me.id)]);
  const entries = applyFilter(all, { resort: sp.resort });
  return (
    <>
      <PageHeader title="Insights" />
      <div className="mb-4 space-y-3">
        <FilterBar filters={filterDefs(resorts, ["resort"])} />
        <div className="grid grid-cols-2 gap-3">
          {ACTIVITIES.map((a) => {
            const n = entries.filter((e) => e.activity === a).length;
            const pct = Math.min(100, Math.round((n / settings.learnThreshold) * 100));
            return (
              <Card key={a} className="p-3">
                <div className="text-xs uppercase tracking-wide text-slate-500">{ACTIVITY_LABEL[a]}</div>
                <div className="text-2xl font-semibold tabular-nums">{n} <span className="text-sm font-normal text-slate-500">entries</span></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${ACTIVITY_LABEL[a]} learning progress`}>
                  <div className="h-full rounded-full bg-sky-700" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {n >= settings.learnThreshold ? "Learning from your data" : `${settings.learnThreshold - n} more to start learning`}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
      {all.length === 0 ? (
        <Card className="space-y-3 text-center">
          <p>Charts appear once you&apos;ve logged a few days.</p>
          <LinkButton href="/log">Log a day</LinkButton>
        </Card>
      ) : (
        <div className="space-y-6">
          <ComfortLegend />
          {ACTIVITIES.map((a) => (
            <ActivitySection key={a} activity={a} entries={entries.filter((e) => e.activity === a)} />
          ))}
        </div>
      )}
    </>
  );
}

function ActivitySection({ activity, entries }: { activity: Activity; entries: LogEntry[] }) {
  const points = toPoints(entries);
  const counts = COMFORTS.map((c) => [c, entries.filter((e) => e.comfort === c).length] as const).filter(([, n]) => n);
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-lg font-semibold">{ACTIVITY_LABEL[activity]}</h2>
        <span className="text-sm text-slate-500">
          {entries.length} entries{points.length < entries.length && `, ${entries.length - points.length} without weather`}
        </span>
      </div>
      {points.length === 0 ? (
        <p className="text-sm text-slate-500">No {ACTIVITY_LABEL[activity].toLowerCase()} days with weather yet.</p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-3">
              <h3 className="mb-1 text-sm font-medium text-slate-700">Warmth score vs feels-like temperature</h3>
              <WarmthScatter points={points} x="apparent" xLabel="Feels-like avg (°C)" />
            </Card>
            <Card className="p-3">
              <h3 className="mb-1 text-sm font-medium text-slate-700">Warmth score vs wind</h3>
              <WarmthScatter points={points} x="wind" xLabel="Max wind (km/h)" />
            </Card>
          </div>
          <div className="flex flex-wrap gap-2">
            {counts.map(([c, n]) => (
              <span key={c} className="inline-flex items-center gap-1 text-xs text-slate-600">
                <ComfortBadge comfort={c} /> ×{n}
              </span>
            ))}
          </div>
          <details className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
            <summary className="cursor-pointer font-medium text-slate-700">Show as table</summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-right tabular-nums">
                <thead className="text-xs text-slate-500">
                  <tr>
                    <th className="text-left font-medium">Date</th>
                    <th className="text-left font-medium">Resort</th>
                    <th className="font-medium">Feels °C</th>
                    <th className="font-medium">Wind</th>
                    <th className="font-medium">Warmth</th>
                    <th className="text-left font-medium pl-3">Comfort</th>
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="text-left py-1">{p.date}</td>
                      <td className="text-left">{p.resort}</td>
                      <td>{p.apparent?.toFixed(1)}</td>
                      <td>{p.wind?.toFixed(0)}</td>
                      <td>{p.warmth}</td>
                      <td className="text-left pl-3"><ComfortBadge comfort={p.comfort} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
