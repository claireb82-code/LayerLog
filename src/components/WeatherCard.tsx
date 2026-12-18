import type { SkiWindow, WeatherCapture } from "@/lib/types";
import { pad2 } from "@/lib/dates";
import { Stat, cx } from "./ui";

const fmt = (n: number | null | undefined, unit = "", digits = 0) => {
  if (n === null || n === undefined) return "–";
  const s = n.toFixed(digits);
  // Avoid "-0" / "-0.0" for values that round to zero.
  return `${Number(s) === 0 ? s.replace("-", "") : s}${unit}`;
};

export function WeatherCard({
  weather,
  window,
  title = "Weather on the mountain",
  loading,
  action,
}: {
  weather?: WeatherCapture | null;
  window: SkiWindow;
  title?: string;
  loading?: boolean;
  action?: React.ReactNode;
}) {
  const s = weather?.summary;
  return (
    <section className={cx("rounded-2xl border p-4", weather?.status === "error" ? "border-amber-300 bg-amber-50" : "border-sky-200 bg-sky-50")}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-sky-950">{title}</h2>
          <p className="text-xs text-slate-600">
            {pad2(window.startHour)}:00–{pad2(window.endHour)}:00
            {weather?.request && <> · at {weather.request.elevation} m</>}
            {weather?.source && <> · {weather.source === "archive" ? "historical archive" : "forecast model"}</>}
          </p>
        </div>
        {action}
      </div>
      {loading && <p className="animate-pulse text-sm text-slate-600">Loading weather…</p>}
      {!loading && weather?.status === "error" && (
        <p className="text-sm text-amber-900">
          Couldn&apos;t load weather: {weather.error}. You can still save — retry from the entry later.
        </p>
      )}
      {!loading && weather?.status === "pending" && <p className="text-sm text-slate-600">Weather not fetched yet.</p>}
      {!loading && !weather && <p className="text-sm text-slate-600">Pick a resort and date to load the weather.</p>}
      {!loading && s && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <Stat label="Feels like" value={fmt(s.apparentAvg, " °C", 1)} sub={`${fmt(s.apparentMin, "°")} to ${fmt(s.apparentMax, "°")}`} />
          <Stat label="Air temp" value={fmt(s.tempAvg, " °C", 1)} sub={`${fmt(s.tempMin, "°")} to ${fmt(s.tempMax, "°")}`} />
          <Stat label="Wind" value={fmt(s.windAvg, " km/h")} sub={`max ${fmt(s.windMax)} · gusts ${fmt(s.gustMax)}`} />
          <Stat label="Sunshine" value={fmt(s.sunshineHours, " h", 1)} sub={`cloud ${fmt(s.cloudAvg, "%")}`} />
          <Stat label="Snowfall" value={fmt(s.snowfallSum, " cm", 1)} sub={`precip ${fmt(s.precipSum, " mm", 1)}`} />
          <Stat label="Humidity" value={fmt(s.humidityAvg, "%")} sub={`${s.hours} h in window`} />
        </div>
      )}
    </section>
  );
}

export function HourlyTable({ weather, window }: { weather: WeatherCapture; window: SkiWindow }) {
  const h = weather.hourly;
  if (!h) return null;
  const rows = h.time
    .map((t, i) => ({ t, i, hour: Number(t.slice(11, 13)) }))
    .filter((r) => r.hour >= Math.max(0, window.startHour - 2) && r.hour < Math.min(24, window.endHour + 2));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-right text-sm tabular-nums">
        <thead className="text-xs text-slate-500">
          <tr>
            <th className="py-1 text-left font-medium">Hour</th>
            <th className="font-medium">Temp</th>
            <th className="font-medium">Feels</th>
            <th className="font-medium">Wind</th>
            <th className="font-medium">Gust</th>
            <th className="font-medium">Snow</th>
            <th className="font-medium">Cloud</th>
            <th className="font-medium">Sun</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ t, i, hour }) => {
            const inWin = hour >= window.startHour && hour < window.endHour;
            return (
              <tr key={t} className={cx("border-t border-slate-100", !inWin && "text-slate-400")}>
                <td className="py-1 text-left">{t.slice(11, 16)}</td>
                <td>{fmt(h.temperature_2m[i], "°", 1)}</td>
                <td>{fmt(h.apparent_temperature[i], "°", 1)}</td>
                <td>{fmt(h.wind_speed_10m[i])}</td>
                <td>{fmt(h.wind_gusts_10m[i])}</td>
                <td>{fmt(h.snowfall[i], "", 1)}</td>
                <td>{fmt(h.cloud_cover[i], "%")}</td>
                <td>{h.sunshine_duration[i] === null ? "–" : `${Math.round((h.sunshine_duration[i] ?? 0) / 60)}′`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
