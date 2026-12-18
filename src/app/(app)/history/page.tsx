import Link from "next/link";
import { requireUser } from "@/lib/auth/server";
import { FilterBar } from "@/components/FilterBar";
import { COMFORT_COLOR, Card, ComfortBadge, LinkButton, PageHeader, cx } from "@/components/ui";
import { listEntries, listResorts } from "@/lib/db/repo";
import { formatDate } from "@/lib/dates";
import { applyFilter, filterDefs, type EntryFilter } from "@/lib/filters";
import { ACTIVITY_LABEL, COMFORT_LABEL, type LogEntry } from "@/lib/types";

export const metadata = { title: "History · Layer Log" };

type Search = EntryFilter & { view?: string };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const [entries, resorts] = await Promise.all([listEntries(me.id), listResorts()]);
  const shown = applyFilter(entries, sp);
  const view = sp.view === "calendar" ? "calendar" : "list";
  const qs = (v: string) => {
    const p = new URLSearchParams(Object.entries(sp).filter(([k, val]) => k !== "view" && val) as [string, string][]);
    if (v === "calendar") p.set("view", "calendar");
    return `/history?${p}`;
  };
  return (
    <>
      <PageHeader title="History">
        <div className="inline-flex rounded-xl bg-slate-200 p-1 text-sm font-semibold">
          {["list", "calendar"].map((v) => (
            <Link key={v} href={qs(v)} className={cx("rounded-lg px-3 py-1.5 capitalize", view === v ? "bg-white shadow" : "text-slate-600")}>
              {v}
            </Link>
          ))}
        </div>
      </PageHeader>
      <div className="mb-4 space-y-2">
        <FilterBar filters={filterDefs(resorts)} />
        <p className="text-sm text-slate-500">
          {shown.length} of {entries.length} {entries.length === 1 ? "entry" : "entries"}
        </p>
      </div>
      {entries.length === 0 ? (
        <Card className="space-y-3 text-center">
          <p>No days logged yet.</p>
          <LinkButton href="/log">Log your first day</LinkButton>
        </Card>
      ) : view === "calendar" ? (
        <Calendar entries={shown} />
      ) : (
        <Timeline entries={shown} />
      )}
    </>
  );
}

function groupByMonth(entries: LogEntry[]) {
  const m = new Map<string, LogEntry[]>();
  for (const e of entries) {
    const k = e.date.slice(0, 7);
    m.set(k, [...(m.get(k) ?? []), e]);
  }
  return [...m.entries()];
}

const round0 = (n: number | null) => (n === null ? "–" : String(Math.round(n) || 0));

const monthLabel = (ym: string) => formatDate(`${ym}-01`, { month: "long", year: "numeric" });

function Timeline({ entries }: { entries: LogEntry[] }) {
  return (
    <div className="space-y-6">
      {groupByMonth(entries).map(([ym, list]) => (
        <section key={ym}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{monthLabel(ym)}</h2>
          <ul className="space-y-2">
            {list.map((e) => (
              <li key={e.id}>
                <Link href={`/entries/${e.id}`} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm hover:border-sky-300">
                  <div className="w-12 shrink-0 text-center">
                    <div className="text-xl font-semibold leading-none">{Number(e.date.slice(8))}</div>
                    <div className="text-xs text-slate-500">{formatDate(e.date, { weekday: "short" })}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{e.resort.name}</span>
                      <span className="text-xs text-slate-500">{ACTIVITY_LABEL[e.activity]}</span>
                      {e.isDemo && <span className="text-xs text-amber-700">demo</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <ComfortBadge comfort={e.comfort} />
                      {e.weather.summary ? (
                        <span className="tabular-nums">
                          feels {round0(e.weather.summary.apparentAvg)}° · wind {round0(e.weather.summary.windMax)} km/h
                        </span>
                      ) : (
                        <span className="text-amber-700">weather missing</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-semibold tabular-nums">{e.warmthScore}</div>
                    <div className="text-[10px] uppercase text-slate-400">warmth</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Calendar({ entries }: { entries: LogEntry[] }) {
  const byDate = new Map<string, LogEntry[]>();
  for (const e of entries) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  const months = [...new Set(entries.map((e) => e.date.slice(0, 7)))];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-xs text-slate-600">
        {(Object.keys(COMFORT_COLOR) as (keyof typeof COMFORT_COLOR)[]).map((c) => (
          <span key={c} className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: COMFORT_COLOR[c] }} />
            {COMFORT_LABEL[c]}
          </span>
        ))}
      </div>
      {months.map((ym) => {
        const [y, m] = ym.split("-").map(Number);
        const first = new Date(Date.UTC(y, m - 1, 1));
        const offset = (first.getUTCDay() + 6) % 7; // Monday first
        const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
        return (
          <Card key={ym}>
            <h2 className="mb-2 font-semibold">{monthLabel(ym)}</h2>
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <div key={i} className="text-slate-400">{d}</div>
              ))}
              {Array.from({ length: offset }, (_, i) => <div key={`o${i}`} />)}
              {Array.from({ length: days }, (_, i) => {
                const date = `${ym}-${String(i + 1).padStart(2, "0")}`;
                const list = byDate.get(date) ?? [];
                const cell = (
                  <div className={cx("flex aspect-square flex-col items-center justify-center rounded-lg", list.length ? "bg-sky-50 font-semibold" : "text-slate-400")}>
                    {i + 1}
                    <div className="mt-0.5 flex gap-0.5">
                      {list.map((e) => (
                        <span key={e.id} className="h-2 w-2 rounded-full" style={{ background: COMFORT_COLOR[e.comfort] }} title={`${e.resort.name}: ${COMFORT_LABEL[e.comfort]}`} />
                      ))}
                    </div>
                  </div>
                );
                return list.length ? <Link key={date} href={`/entries/${list[0].id}`}>{cell}</Link> : <div key={date}>{cell}</div>;
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
