import { SLOTS, type LogEntry } from "./types";

const COLUMNS: [string, (e: LogEntry) => unknown][] = [
  ["id", (e) => e.id],
  ["date", (e) => e.date],
  ["activity", (e) => e.activity],
  ["resort", (e) => e.resort.name],
  ["resort_elevation_m", (e) => e.resort.elevationM],
  ["window_start", (e) => e.window.startHour],
  ["window_end", (e) => e.window.endHour],
  ["weather_status", (e) => e.weather.status],
  ["weather_source", (e) => e.weather.source],
  ...(
    [
      "tempMin", "tempAvg", "tempMax", "apparentMin", "apparentAvg", "apparentMax", "windAvg", "windMax",
      "gustMax", "precipSum", "snowfallSum", "cloudAvg", "sunshineHours", "humidityAvg",
    ] as const
  ).map((k) => [k, (e: LogEntry) => e.weather.summary?.[k]] as [string, (e: LogEntry) => unknown]),
  ...SLOTS.map((s) => [s, (e: LogEntry) => e.clothing[s].map((i) => `${i.item} (${i.warmth})`).join("; ")] as [string, (e: LogEntry) => unknown]),
  ["eyewear", (e) => e.eyewear],
  ["comfort", (e) => e.comfort],
  ["warmth_score", (e) => e.warmthScore],
  ["note_start", (e) => e.phaseNotes.start],
  ["note_uphill", (e) => e.phaseNotes.uphill],
  ["note_midday", (e) => e.phaseNotes.midday],
  ["note_descent", (e) => e.phaseNotes.descent],
  ["note_lift_queues", (e) => e.phaseNotes.liftQueues],
  ["would_change", (e) => e.wouldChange],
  ["touring_max_elevation_m", (e) => e.touring?.maxElevationM],
  ["touring_ascent_minutes", (e) => e.touring?.ascentMinutes],
  ["touring_changed_layers", (e) => e.touring?.changedLayers],
  ["is_demo", (e) => e.isDemo ?? false],
  ["schema_version", (e) => e.schemaVersion],
  ["created_at", (e) => e.createdAt],
  ["updated_at", (e) => e.updatedAt],
];

function cell(v: unknown): string {
  if (v === undefined || v === null) return "";
  let s = String(v);
  // Neutralise spreadsheet formula injection.
  if (/^[=+\-@\t\r]/.test(s) && typeof v === "string") s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per entry; weather summary flattened, raw hourly data omitted (it's in the JSON export). */
export function entriesToCsv(entries: LogEntry[]): string {
  const rows = [COLUMNS.map(([h]) => h).join(",")];
  for (const e of entries) rows.push(COLUMNS.map(([, f]) => cell(f(e))).join(","));
  return rows.join("\r\n") + "\r\n";
}
