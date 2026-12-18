/**
 * Synthetic demo data (no network). Used by `npm run seed -- --demo` and by tests.
 * Days follow a hidden "true" preference so charts and predictions look plausible.
 */
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_SETTINGS,
  HOURLY_VARS,
  emptyClothing,
  type Activity,
  type Clothing,
  type Comfort,
  type HourlyData,
  type LogEntry,
  type Resort,
  type Settings,
} from "./types";
import { summarizeWeather } from "./weather/summarize";
import { warmthScore } from "./warmth";

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function syntheticHourly(
  date: string,
  rnd: () => number,
  opts: { meanTemp: number; wind: number; sunny: number },
): HourlyData {
  const h = { time: [] } as unknown as HourlyData;
  for (const v of HOURLY_VARS) h[v] = [];
  for (let hour = 0; hour < 24; hour++) {
    const diurnal = -Math.cos(((hour - 3) / 24) * 2 * Math.PI) * 3;
    const temp = opts.meanTemp + diurnal + (rnd() - 0.5);
    const wind = Math.max(0, opts.wind + (rnd() - 0.5) * 8);
    const apparent = temp - wind * 0.18 + (opts.sunny > 0.5 && hour > 9 && hour < 16 ? 1.5 : 0);
    const sunny = hour >= 8 && hour <= 16 && rnd() < opts.sunny;
    const snow = !sunny && opts.sunny < 0.3 && rnd() < 0.4 ? Math.round(rnd() * 8) / 10 : 0;
    h.time.push(`${date}T${String(hour).padStart(2, "0")}:00`);
    h.temperature_2m.push(Math.round(temp * 10) / 10);
    h.apparent_temperature.push(Math.round(apparent * 10) / 10);
    h.wind_speed_10m.push(Math.round(wind * 10) / 10);
    h.wind_gusts_10m.push(Math.round(wind * 1.7 * 10) / 10);
    h.precipitation.push(Math.round(snow * 0.7 * 10) / 10);
    h.snowfall.push(snow);
    h.cloud_cover.push(sunny ? Math.round(rnd() * 25) : Math.round(60 + rnd() * 40));
    h.sunshine_duration.push(sunny ? 3600 : 0);
    h.relative_humidity_2m.push(Math.round(sunny ? 45 + rnd() * 20 : 75 + rnd() * 20));
  }
  return h;
}

const KITS: { min: number; clothing: Clothing }[] = (() => {
  const k = (parts: Partial<Clothing>): Clothing => ({ ...emptyClothing(), ...parts });
  const core: Partial<Clothing> = {
    base: [{ item: "Merino 200 long-sleeve", warmth: "medium" }],
    shell: [{ item: "Gore-Tex hardshell", warmth: "medium" }],
    legsBase: [{ item: "Merino leggings", warmth: "light" }],
    legsShell: [{ item: "Ski pants", warmth: "medium" }],
    gloves: [{ item: "Leather gloves", warmth: "medium" }],
    head: [{ item: "Helmet liner", warmth: "light" }],
  };
  return [
    { min: 4, clothing: k({ ...core, gloves: [{ item: "Thin gloves", warmth: "light" }] }) },
    { min: 8, clothing: k(core) },
    { min: 10, clothing: k({ ...core, mid: [{ item: "Grid fleece", warmth: "medium" }] }) },
    {
      min: 12,
      clothing: k({
        ...core,
        mid: [{ item: "Grid fleece", warmth: "medium" }],
        insulation: [{ item: "Light synthetic puffy", warmth: "light" }],
      }),
    },
    {
      min: 14,
      clothing: k({
        ...core,
        mid: [{ item: "Grid fleece", warmth: "medium" }],
        insulation: [{ item: "Down jacket", warmth: "heavy" }],
        gloves: [{ item: "Mittens", warmth: "heavy" }],
        extras: [{ item: "Neck gaiter", warmth: "medium" }],
      }),
    },
  ];
})();

function comfortFor(diff: number): Comfort {
  if (diff <= -3) return "much_too_cold";
  if (diff <= -1.2) return "slightly_cold";
  if (diff < 1.2) return "just_right";
  if (diff < 3) return "slightly_warm";
  return "much_too_warm";
}

export function demoEntries(
  resorts: Pick<Resort, "id" | "name" | "latitude" | "longitude" | "elevationM">[],
  count = 10,
  seed = 42,
  settings: Settings = DEFAULT_SETTINGS,
  today = new Date().toISOString().slice(0, 10),
  userId = "demo-user",
): LogEntry[] {
  const rnd = mulberry32(seed);
  const out: LogEntry[] = [];
  const base = Date.parse(today + "T00:00:00Z");
  for (let i = 0; i < count; i++) {
    const date = new Date(base - (i * 4 + 2 + Math.floor(rnd() * 3)) * 86_400_000).toISOString().slice(0, 10);
    const activity: Activity = rnd() < 0.3 ? "touring" : "piste";
    const resort = resorts[Math.floor(rnd() * resorts.length)];
    const meanTemp = -14 + rnd() * 16;
    const wind = 5 + rnd() * 40;
    const sunny = rnd();
    const hourly = syntheticHourly(date, rnd, { meanTemp, wind, sunny });
    const window = { ...settings.defaultWindow };
    const summary = summarizeWeather(hourly, window);
    // Hidden truth: what would have felt right.
    const ideal =
      8 - 0.35 * (summary.apparentAvg ?? 0) + 0.04 * Math.max(0, (summary.windMax ?? 0) - 20) -
      (activity === "touring" ? 3 : 0);
    // Pick a kit with some noise in judgement.
    const guess = ideal + (rnd() - 0.5) * 6;
    const kit = [...KITS].reverse().find((k) => guess >= k.min) ?? KITS[0];
    const clothing = structuredClone(kit.clothing);
    const score = warmthScore(clothing, settings);
    const now = new Date().toISOString();
    out.push({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: `demo${String(i).padStart(3, "0")}${Math.floor(rnd() * 1e6).toString(36)}`,
      userId,
      date,
      activity,
      resortId: resort.id,
      resort: {
        name: resort.name,
        latitude: resort.latitude,
        longitude: resort.longitude,
        elevationM: resort.elevationM,
      },
      window,
      weather: {
        status: "ok",
        source: "archive",
        fetchedAt: now,
        request: {
          latitude: resort.latitude,
          longitude: resort.longitude,
          elevation: resort.elevationM,
          date,
          timezone: "Europe/Zurich",
        },
        hourly,
        summary,
      },
      clothing,
      eyewear: sunny > 0.5 ? "glasses" : "goggles",
      comfort: comfortFor(score - ideal),
      phaseNotes: {},
      wouldChange: score - ideal < -1.2 ? "Bring a warmer layer" : score - ideal > 1.2 ? "Leave the extra layer at home" : undefined,
      touring:
        activity === "touring"
          ? { maxElevationM: 2400 + Math.round(rnd() * 500), ascentMinutes: 90 + Math.round(rnd() * 120), changedLayers: rnd() < 0.7 }
          : undefined,
      warmthScore: score,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });
  }
  return out;
}
