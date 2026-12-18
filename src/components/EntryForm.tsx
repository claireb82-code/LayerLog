"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { previewWeatherAction, saveEntryAction } from "@/app/actions";
import type { ItemUse } from "@/lib/history";
import { pad2 } from "@/lib/dates";
import {
  ACTIVITIES,
  ACTIVITY_LABEL,
  COMFORTS,
  COMFORT_LABEL,
  EYEWEAR,
  SLOTS,
  SLOT_HINT,
  SLOT_LABEL,
  WARMTHS,
  emptyClothing,
  type Activity,
  type Clothing,
  type Comfort,
  type Eyewear,
  type LogEntry,
  type PhaseNotes,
  type Resort,
  type Settings,
  type SkiWindow,
  type Slot,
  type TouringDetails,
  type WeatherCapture,
} from "@/lib/types";
import { warmthScore } from "@/lib/warmth";
import { COMFORT_COLOR, Button, ErrorNote, cx } from "./ui";
import { WeatherCard } from "./WeatherCard";

function Segmented<T extends string>({
  value,
  options,
  onChange,
  labels,
  name,
}: {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  labels?: Partial<Record<T, string>>;
  name: string;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="inline-flex w-full rounded-xl bg-slate-200 p-1">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={cx(
            "min-h-10 flex-1 rounded-lg px-2 text-sm font-semibold capitalize transition",
            value === o ? "bg-white text-sky-900 shadow" : "text-slate-600",
          )}
        >
          {labels?.[o] ?? o}
        </button>
      ))}
    </div>
  );
}

const PHASES: { key: keyof PhaseNotes; label: string; only?: Activity }[] = [
  { key: "start", label: "Start of day" },
  { key: "uphill", label: "Uphill", only: "touring" },
  { key: "midday", label: "Midday" },
  { key: "descent", label: "Descent" },
  { key: "liftQueues", label: "Lift queues", only: "piste" },
];

export interface EntryFormProps {
  resorts: Resort[];
  settings: Settings;
  history: Record<Slot, ItemUse[]>;
  today: string;
  /** Most recent entry, used to pre-fill clothing for a new log. */
  lastEntry?: LogEntry | null;
  entry?: LogEntry | null;
}

export function EntryForm({ resorts, settings, history, today, lastEntry, entry }: EntryFormProps) {
  const router = useRouter();
  const [date, setDate] = useState(entry?.date ?? today);
  const [resortId, setResortId] = useState(entry?.resortId ?? lastEntry?.resortId ?? resorts[0]?.id ?? "");
  const [activity, setActivity] = useState<Activity>(entry?.activity ?? lastEntry?.activity ?? "piste");
  const [skiWindow, setWindow] = useState<SkiWindow>(entry?.window ?? settings.defaultWindow);
  const [showWindow, setShowWindow] = useState(false);
  const [clothing, setClothing] = useState<Clothing>(() => {
    const base = entry?.clothing ?? emptyClothing();
    const c = structuredClone(base);
    // Always show at least one row per core slot.
    for (const s of SLOTS) if (c[s].length === 0 && s !== "extras") c[s] = [{ item: "", warmth: "medium" }];
    return c;
  });
  const [eyewear, setEyewear] = useState<Eyewear>(entry?.eyewear ?? "goggles");
  const [comfort, setComfort] = useState<Comfort | null>(entry?.comfort ?? null);
  const [phaseNotes, setPhaseNotes] = useState<PhaseNotes>(entry?.phaseNotes ?? {});
  const [showPhases, setShowPhases] = useState(Object.values(entry?.phaseNotes ?? {}).some(Boolean));
  const [wouldChange, setWouldChange] = useState(entry?.wouldChange ?? "");
  const [touring, setTouring] = useState<TouringDetails>(entry?.touring ?? {});
  const [weather, setWeather] = useState<WeatherCapture | null>(entry?.weather ?? null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  // Load the weather preview whenever resort/date/window change.
  const reqId = useRef(0);
  const firstRun = useRef(true);
  useEffect(() => {
    if (!resortId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    // Editing an entry: keep the stored weather until something actually changes.
    if (firstRun.current && entry && entry.weather.status === "ok") {
      firstRun.current = false;
      return;
    }
    firstRun.current = false;
    const id = ++reqId.current;
    const t = setTimeout(async () => {
      setWeatherLoading(true);
      const r = await previewWeatherAction(resortId, date, skiWindow);
      if (id !== reqId.current) return;
      setWeatherLoading(false);
      setWeather(r.ok ? r.weather : { status: "error", error: r.error });
    }, 350);
    return () => clearTimeout(t);
  }, [resortId, date, skiWindow, entry]);

  const score = useMemo(() => warmthScore(clothing, settings), [clothing, settings]);

  const setSlot = (slot: Slot, fn: (rows: Clothing[Slot]) => Clothing[Slot]) =>
    setClothing((c) => ({ ...c, [slot]: fn(c[slot]) }));

  const copyLast = () => {
    if (!lastEntry) return;
    const c = structuredClone(lastEntry.clothing);
    for (const s of SLOTS) if (c[s].length === 0 && s !== "extras") c[s] = [{ item: "", warmth: "medium" }];
    setClothing(c);
    setEyewear(lastEntry.eyewear);
  };

  const submit = () => {
    setError(null);
    if (!comfort) {
      setError("Pick how the day felt before saving.");
      return;
    }
    startSaving(async () => {
      const r = await saveEntryAction(entry?.id ?? null, {
        date,
        activity,
        resortId,
        window: skiWindow,
        clothing,
        eyewear,
        comfort,
        phaseNotes,
        wouldChange,
        touring: activity === "touring" ? touring : undefined,
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      router.push(`/entries/${r.id}${r.weatherStatus !== "ok" ? "?weather=failed" : ""}`);
      router.refresh();
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-5"
    >
      <Segmented name="Activity" value={activity} options={ACTIVITIES} onChange={setActivity} labels={ACTIVITY_LABEL} />

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="date">Date</label>
          <input id="date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="resort">Resort</label>
          <select id="resort" value={resortId} onChange={(e) => setResortId(e.target.value)} required>
            {resorts.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <WeatherCard
        weather={weather}
        window={skiWindow}
        loading={weatherLoading}
        action={
          <button type="button" className="text-xs font-semibold text-sky-800 underline" onClick={() => setShowWindow((v) => !v)}>
            {showWindow ? "Done" : "Change hours"}
          </button>
        }
      />
      {showWindow && (
        <div className="flex items-center gap-2 text-sm">
          <span>Ski window</span>
          <select aria-label="Start hour" value={skiWindow.startHour} onChange={(e) => setWindow((w) => ({ ...w, startHour: +e.target.value }))}>
            {Array.from({ length: 23 }, (_, h) => (
              <option key={h} value={h} disabled={h >= skiWindow.endHour}>
                {pad2(h)}:00
              </option>
            ))}
          </select>
          <span>to</span>
          <select aria-label="End hour" value={skiWindow.endHour} onChange={(e) => setWindow((w) => ({ ...w, endHour: +e.target.value }))}>
            {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
              <option key={h} value={h} disabled={h <= skiWindow.startHour}>
                {pad2(h)}:00
              </option>
            ))}
          </select>
        </div>
      )}

      {activity === "touring" && (
        <fieldset className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <legend className="px-1 text-sm font-semibold">Touring details</legend>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="maxEl">Max elevation (m)</label>
              <input id="maxEl" type="number" inputMode="numeric" min={0} max={9000} value={touring.maxElevationM ?? ""} onChange={(e) => setTouring((t) => ({ ...t, maxElevationM: e.target.value === "" ? undefined : +e.target.value }))} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="ascent">Ascent time (min)</label>
              <input id="ascent" type="number" inputMode="numeric" min={0} max={1440} value={touring.ascentMinutes ?? ""} onChange={(e) => setTouring((t) => ({ ...t, ascentMinutes: e.target.value === "" ? undefined : +e.target.value }))} />
            </div>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!!touring.changedLayers} onChange={(e) => setTouring((t) => ({ ...t, changedLayers: e.target.checked }))} />
            Changed layers between uphill and descent
          </label>
        </fieldset>
      )}

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">What I wore</h2>
          {!entry && lastEntry && (
            <button type="button" onClick={copyLast} className="text-xs font-semibold text-sky-800 underline">
              Copy from {lastEntry.date}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-500">
          For each item, pick how warm it is: <b>Light</b>, <b>Medium</b> or <b>Heavy</b> for that kind of layer
          (e.g. a thin merino base is Light, an expedition-weight one is Heavy). This feeds the warmth score.
        </p>
        {SLOTS.map((slot) => (
          <SlotEditor
            key={slot}
            slot={slot}
            rows={clothing[slot]}
            history={history[slot]}
            onChange={(fn) => setSlot(slot, fn)}
          />
        ))}
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-slate-700">Eyewear</span>
          <Segmented name="Eyewear" value={eyewear} options={EYEWEAR} onChange={setEyewear} />
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">How did it feel?</h2>
        <div role="radiogroup" aria-label="Comfort" className="grid grid-cols-5 gap-1.5">
          {COMFORTS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={comfort === c}
              onClick={() => setComfort(c)}
              className={cx(
                "flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 text-center text-[11px] font-semibold leading-tight",
                comfort === c ? "text-white" : "border-slate-200 bg-white text-slate-700",
              )}
              style={comfort === c ? { background: COMFORT_COLOR[c], borderColor: COMFORT_COLOR[c] } : undefined}
            >
              <span className="h-3 w-3 rounded-full" style={{ background: comfort === c ? "white" : COMFORT_COLOR[c] }} />
              {COMFORT_LABEL[c]}
            </button>
          ))}
        </div>
        <button type="button" className="text-sm font-semibold text-sky-800 underline" onClick={() => setShowPhases((v) => !v)}>
          {showPhases ? "Hide" : "Add"} notes per phase
        </button>
        {showPhases && (
          <div className="grid gap-3 sm:grid-cols-2">
            {PHASES.filter((p) => !p.only || p.only === activity).map((p) => (
              <div key={p.key} className="flex flex-col gap-1">
                <label htmlFor={`phase-${p.key}`}>{p.label}</label>
                <input id={`phase-${p.key}`} value={phaseNotes[p.key] ?? ""} onChange={(e) => setPhaseNotes((n) => ({ ...n, [p.key]: e.target.value }))} />
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label htmlFor="change">Would change next time</label>
          <textarea id="change" rows={2} value={wouldChange} onChange={(e) => setWouldChange(e.target.value)} />
        </div>
      </section>

      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur md:bottom-4">
        <div className="text-sm">
          <div className="text-xs text-slate-500">Warmth score</div>
          <div className="text-xl font-semibold tabular-nums">{score}</div>
        </div>
        <Button type="submit" disabled={saving} className="flex-1">
          {saving ? "Saving…" : entry ? "Save changes" : "Save day"}
        </Button>
      </div>
    </form>
  );
}

function SlotEditor({
  slot,
  rows,
  history,
  onChange,
}: {
  slot: Slot;
  rows: Clothing[Slot];
  history: ItemUse[];
  onChange: (fn: (rows: Clothing[Slot]) => Clothing[Slot]) => void;
}) {
  const listId = `hist-${slot}`;
  return (
    <div className="border-t border-slate-100 pt-3 first:border-t-0 first:pt-0">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-sm font-medium text-slate-700">{SLOT_LABEL[slot]}</span>
        <button
          type="button"
          className="text-xs font-semibold text-sky-800"
          onClick={() => onChange((r) => [...r, { item: "", warmth: "medium" }])}
        >
          + add
        </button>
      </div>
      <datalist id={listId}>
        {history.map((h) => (
          <option key={h.item} value={h.item} />
        ))}
      </datalist>
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <input
              aria-label={`${SLOT_LABEL[slot]} item ${i + 1}`}
              className="min-w-0 basis-full sm:basis-0 sm:flex-1"
              list={listId}
              placeholder={SLOT_HINT[slot]}
              value={row.item}
              onChange={(e) => {
                const v = e.target.value;
                // Picking a previously used item also picks its last warmth.
                const known = history.find((h) => h.item.toLowerCase() === v.trim().toLowerCase());
                onChange((r) => r.map((x, j) => (j === i ? { item: v, warmth: known?.warmth ?? x.warmth } : x)));
              }}
            />
            <div className="flex flex-1 rounded-lg bg-slate-100 p-0.5 sm:flex-none" role="radiogroup" aria-label={`Warmth of ${SLOT_LABEL[slot].toLowerCase()} item ${i + 1}`}>
              {WARMTHS.map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={row.warmth === w}
                  onClick={() => onChange((r) => r.map((x, j) => (j === i ? { ...x, warmth: w } : x)))}
                  className={cx("h-9 flex-1 rounded-md px-3 text-xs font-semibold capitalize", row.warmth === w ? "bg-white text-sky-900 shadow" : "text-slate-500")}
                >
                  {w}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label="Remove"
              className="h-9 w-8 text-lg text-slate-400 hover:text-red-600"
              onClick={() => onChange((r) => r.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </div>
        ))}
        {rows.length === 0 && <p className="text-xs text-slate-400">None</p>}
      </div>
    </div>
  );
}
