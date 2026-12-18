import { requireUser } from "@/lib/auth/server";
import { notFound } from "next/navigation";
import { Card, ComfortBadge, LinkButton, PageHeader } from "@/components/ui";
import { HourlyTable, WeatherCard } from "@/components/WeatherCard";
import { getEntry } from "@/lib/db/repo";
import { formatDate } from "@/lib/dates";
import { ACTIVITY_LABEL, SLOTS, SLOT_LABEL } from "@/lib/types";
import { DeleteEntryButton, RetryWeatherButton } from "./EntryActions";

export default async function EntryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ weather?: string }>;
}) {
  const { id } = await params;
  const { weather: weatherFlag } = await searchParams;
  const me = await requireUser();
  const e = await getEntry(me.id, id);
  if (!e) notFound();
  const phases = Object.entries(e.phaseNotes).filter(([, v]) => v);
  const phaseLabel: Record<string, string> = { start: "Start of day", midday: "Midday", descent: "Descent", liftQueues: "Lift queues", uphill: "Uphill" };
  return (
    <div className="space-y-4">
      <PageHeader title={formatDate(e.date)}>
        <LinkButton variant="secondary" href={`/entries/${e.id}/edit`}>Edit</LinkButton>
      </PageHeader>
      <div className="-mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-900">{ACTIVITY_LABEL[e.activity]}</span>
        <span>{e.resort.name}</span>
        <ComfortBadge comfort={e.comfort} />
        {e.isDemo && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">demo data</span>}
      </div>
      {weatherFlag === "failed" && e.weather.status !== "ok" && (
        <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">Saved — but the weather didn&apos;t load. Retry below when you have signal.</p>
      )}
      <WeatherCard
        weather={e.weather}
        window={e.window}
        action={e.weather.status !== "ok" ? <RetryWeatherButton id={e.id} /> : undefined}
      />
      <Card>
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-semibold">What I wore</h2>
          <span className="text-sm text-slate-500">warmth score <b className="text-lg text-slate-900 tabular-nums">{e.warmthScore}</b></span>
        </div>
        <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          {SLOTS.filter((s) => e.clothing[s].length).map((s) => (
            <div key={s}>
              <dt className="text-xs uppercase tracking-wide text-slate-500">{SLOT_LABEL[s]}</dt>
              <dd className="text-sm">
                {e.clothing[s].map((i) => (
                  <span key={i.item} className="mr-2">{i.item} <span className="text-xs text-slate-400">({i.warmth})</span></span>
                ))}
              </dd>
            </div>
          ))}
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Eyewear</dt>
            <dd className="text-sm capitalize">{e.eyewear}</dd>
          </div>
        </dl>
      </Card>
      {(e.touring || phases.length > 0 || e.wouldChange) && (
        <Card className="space-y-3 text-sm">
          {e.touring && (
            <div className="grid grid-cols-3 gap-2">
              <div><div className="text-xs text-slate-500">Max elevation</div>{e.touring.maxElevationM ? `${e.touring.maxElevationM} m` : "–"}</div>
              <div><div className="text-xs text-slate-500">Ascent</div>{e.touring.ascentMinutes ? `${e.touring.ascentMinutes} min` : "–"}</div>
              <div><div className="text-xs text-slate-500">Changed layers</div>{e.touring.changedLayers === undefined ? "–" : e.touring.changedLayers ? "Yes" : "No"}</div>
            </div>
          )}
          {phases.map(([k, v]) => (
            <p key={k}><b>{phaseLabel[k]}:</b> {v}</p>
          ))}
          {e.wouldChange && <p><b>Next time:</b> {e.wouldChange}</p>}
        </Card>
      )}
      {e.weather.hourly && (
        <Card>
          <h2 className="mb-2 font-semibold">Hourly</h2>
          <HourlyTable weather={e.weather} window={e.window} />
        </Card>
      )}
      <div className="flex justify-end">
        <DeleteEntryButton id={e.id} />
      </div>
    </div>
  );
}
