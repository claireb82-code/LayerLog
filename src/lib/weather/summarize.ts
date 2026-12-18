import type { HourlyData, SkiWindow, WeatherSummary } from "../types";

const round1 = (n: number) => Math.round(n * 10) / 10;

function stats(values: (number | null | undefined)[]) {
  const v = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  if (v.length === 0) return { min: null, max: null, avg: null, sum: null };
  const sum = v.reduce((a, b) => a + b, 0);
  return {
    min: round1(Math.min(...v)),
    max: round1(Math.max(...v)),
    avg: round1(sum / v.length),
    sum: round1(sum),
  };
}

/** Hour of an Open-Meteo local ISO timestamp ("2026-01-10T09:00"). */
export function hourOf(time: string): number {
  return Number(time.slice(11, 13));
}

/** Indices of hours inside [startHour, endHour) — e.g. 09:00–16:00 covers 09..15. */
export function windowIndices(hourly: HourlyData, window: SkiWindow): number[] {
  const idx: number[] = [];
  hourly.time.forEach((t, i) => {
    const h = hourOf(t);
    if (h >= window.startHour && h < window.endHour) idx.push(i);
  });
  return idx;
}

export function summarizeWeather(hourly: HourlyData, window: SkiWindow): WeatherSummary {
  const idx = windowIndices(hourly, window);
  const pick = (k: keyof Omit<HourlyData, "time">) => idx.map((i) => hourly[k]?.[i] ?? null);
  const t = stats(pick("temperature_2m"));
  const a = stats(pick("apparent_temperature"));
  const w = stats(pick("wind_speed_10m"));
  const g = stats(pick("wind_gusts_10m"));
  const p = stats(pick("precipitation"));
  const s = stats(pick("snowfall"));
  const c = stats(pick("cloud_cover"));
  const sun = stats(pick("sunshine_duration")); // seconds per hour
  const rh = stats(pick("relative_humidity_2m"));
  return {
    hours: idx.length,
    tempMin: t.min,
    tempAvg: t.avg,
    tempMax: t.max,
    apparentMin: a.min,
    apparentAvg: a.avg,
    apparentMax: a.max,
    windAvg: w.avg,
    windMax: w.max,
    gustMax: g.max,
    precipSum: p.sum,
    snowfallSum: s.sum,
    cloudAvg: c.avg === null ? null : Math.round(c.avg),
    sunshineHours: sun.sum === null ? null : round1(sun.sum / 3600),
    humidityAvg: rh.avg === null ? null : Math.round(rh.avg),
  };
}
