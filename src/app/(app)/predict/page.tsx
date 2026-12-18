import Link from "next/link";
import { requireUser } from "@/lib/auth/server";
import { Button, Card, ComfortBadge, PageHeader, cx } from "@/components/ui";
import { WeatherCard } from "@/components/WeatherCard";
import { getSettings, listEntries, listResorts } from "@/lib/db/repo";
import { addDays, formatDate, todayIn } from "@/lib/dates";
import { predict, type Prediction } from "@/lib/model/predict";
import { ACTIVITIES, ACTIVITY_LABEL, SLOTS, SLOT_LABEL, type Activity, type Clothing } from "@/lib/types";
import { fetchDayWeather } from "@/lib/weather/openMeteo";

export const metadata = { title: "Predict · Layer Log" };

type Search = { resort?: string; date?: string; activity?: string };

export default async function PredictPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const [resorts, settings, entries] = await Promise.all([listResorts(), getSettings(me.id), listEntries(me.id)]);
  const today = todayIn();
  const dates = Array.from({ length: 8 }, (_, i) => addDays(today, i));
  const resortId = sp.resort && resorts.some((r) => r.id === sp.resort) ? sp.resort : (entries[0]?.resortId ?? resorts[0]?.id);
  const date = sp.date && dates.includes(sp.date) ? sp.date : dates[1];
  const activity: Activity = sp.activity === "touring" ? "touring" : "piste";
  const resort = resorts.find((r) => r.id === resortId);

  const weather = resort ? await fetchDayWeather(resort, date, settings.defaultWindow, { today }) : null;
  const prediction = weather?.summary ? predict(weather.summary, activity, entries, settings) : null;

  return (
    <div className="space-y-4">
      <PageHeader title="What should I wear?" />
      <form className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4" method="get">
        <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
          <label htmlFor="p-resort">Resort</label>
          <select id="p-resort" name="resort" defaultValue={resortId}>
            {resorts.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="p-date">Day</label>
          <select id="p-date" name="date" defaultValue={date}>
            {dates.map((d, i) => <option key={d} value={d}>{i === 0 ? "Today" : i === 1 ? "Tomorrow" : formatDate(d, { weekday: "short", day: "numeric", month: "short" })}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="p-act">Activity</label>
          <select id="p-act" name="activity" defaultValue={activity}>
            {ACTIVITIES.map((a) => <option key={a} value={a}>{ACTIVITY_LABEL[a]}</option>)}
          </select>
        </div>
        <Button type="submit" className="col-span-2 self-end sm:col-span-1">Predict</Button>
      </form>

      {weather && <WeatherCard weather={weather} window={settings.defaultWindow} title={`Forecast · ${resort?.name}, ${formatDate(date, { weekday: "long", day: "numeric", month: "short" })}`} />}
      {weather?.status === "error" && <p className="text-sm text-slate-600">Without a forecast there&apos;s nothing to predict from. Try again shortly.</p>}
      {prediction && <PredictionView p={prediction} />}
    </div>
  );
}

function KitList({ kit }: { kit: Clothing }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
      {SLOTS.filter((s) => kit[s].length).map((s) => (
        <div key={s}>
          <dt className="text-xs uppercase tracking-wide text-slate-500">{SLOT_LABEL[s]}</dt>
          <dd className="text-sm">{kit[s].map((i) => `${i.item} (${i.warmth})`).join(", ")}</dd>
        </div>
      ))}
    </dl>
  );
}

const CONF_STYLE = { low: "bg-amber-100 text-amber-900", medium: "bg-sky-100 text-sky-900", high: "bg-emerald-100 text-emerald-900" };

function PredictionView({ p }: { p: Prediction }) {
  const pct = Math.min(100, Math.round((p.n / p.threshold) * 100));
  return (
    <>
      {p.phase === 1 && (
        <Card className="border-amber-200 bg-amber-50">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-semibold text-amber-950">Not enough data yet</h2>
            <span className="text-sm tabular-nums text-amber-900">{p.n} / {p.threshold} {ACTIVITY_LABEL[p.activity].toLowerCase()} days</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-amber-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress toward learning from your data">
            <div className="h-full rounded-full bg-amber-600" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm text-amber-900">This is a rule-of-thumb kit from feels-like temperature and wind. Once you&apos;ve logged {p.threshold} days it will learn from your own.</p>
        </Card>
      )}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Recommended kit</h2>
          <div className="flex items-center gap-2 text-sm">
            <span className={cx("rounded-full px-2 py-0.5 text-xs font-semibold", CONF_STYLE[p.confidence.level])}>{p.confidence.level} confidence</span>
            <span className="text-slate-500">target <b className="text-slate-900 tabular-nums">{p.targetScore}</b> · kit <b className="text-slate-900 tabular-nums">{p.kitScore}</b></span>
          </div>
        </div>
        <KitList kit={p.kit} />
        {p.changes.length > 0 && (
          <div className="rounded-xl bg-slate-50 p-3 text-sm">
            <div className="mb-1 font-medium">{p.anchor ? <>Compared with <Link className="underline" href={`/entries/${p.anchor.id}`}>{p.anchor.date}</Link>:</> : "Adjusted from a basic kit:"}</div>
            <ul className="list-disc pl-5">{p.changes.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
        )}
        <div className="space-y-1 text-sm text-slate-700">
          <h3 className="font-medium text-slate-900">Why</h3>
          {p.explanation.map((e, i) => <p key={i}>{e}</p>)}
        </div>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Most similar days</h2>
        {p.similar.length === 0 ? (
          <p className="text-sm text-slate-500">No {ACTIVITY_LABEL[p.activity].toLowerCase()} days with weather logged yet.</p>
        ) : (
          <ul className="space-y-3">
            {p.similar.map((s) => {
              const w = s.entry.weather.summary!;
              return (
                <li key={s.entry.id} className="rounded-xl border border-slate-200 p-3">
                  <Link href={`/entries/${s.entry.id}`} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium underline-offset-2 hover:underline">{formatDate(s.entry.date)}</span>
                    <span className="text-sm text-slate-500">{s.entry.resort.name}</span>
                    <ComfortBadge comfort={s.entry.comfort} />
                    <span className="ml-auto text-xs text-slate-500 tabular-nums">warmth {s.entry.warmthScore}</span>
                  </Link>
                  <p className="mt-1 text-xs tabular-nums text-slate-600">
                    feels {w.apparentAvg?.toFixed(1)} °C · wind max {w.windMax?.toFixed(0)} km/h · sun {w.sunshineHours?.toFixed(1)} h · similarity {Math.round(100 * Math.exp(-s.distance))}%
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {SLOTS.flatMap((sl) => s.entry.clothing[sl].map((i) => i.item)).join(" · ")}
                  </p>
                  {s.entry.wouldChange && <p className="mt-1 text-xs italic text-slate-500">Next time: {s.entry.wouldChange}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
