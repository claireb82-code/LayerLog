import {
  HOURLY_VARS,
  type HourlyData,
  type ResortSnapshot,
  type SkiWindow,
  type WeatherCapture,
} from "../types";
import { summarizeWeather } from "./summarize";

const ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

/** ERA5 archive data lags real time by ~5 days; use the forecast API for anything newer. */
const ARCHIVE_LAG_DAYS = 6;
/** The forecast API also serves past days, up to about three months back. */
const FORECAST_PAST_DAYS = 90;

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export function chooseSource(date: string, today: string): "archive" | "forecast" {
  return daysBetween(date, today) > ARCHIVE_LAG_DAYS ? "archive" : "forecast";
}

export function buildUrl(source: "archive" | "forecast", resort: ResortSnapshot, date: string): string {
  const params = new URLSearchParams({
    latitude: String(resort.latitude),
    longitude: String(resort.longitude),
    // Statistical downscaling to the mountain, not the grid cell's (valley-ish) mean height.
    elevation: String(resort.elevationM),
    hourly: HOURLY_VARS.join(","),
    start_date: date,
    end_date: date,
    timezone: "auto",
    wind_speed_unit: "kmh",
  });
  return `${source === "archive" ? ARCHIVE_URL : FORECAST_URL}?${params}`;
}

type OpenMeteoResponse = {
  elevation?: number;
  timezone?: string;
  hourly?: Record<string, unknown>;
  error?: boolean;
  reason?: string;
};

function parseHourly(json: OpenMeteoResponse): HourlyData {
  const h = json.hourly;
  if (!h || !Array.isArray(h.time)) throw new Error("Open-Meteo response had no hourly data");
  const out = { time: h.time as string[] } as HourlyData;
  for (const v of HOURLY_VARS) {
    const arr = h[v];
    out[v] = Array.isArray(arr) ? (arr as (number | null)[]) : h.time.map(() => null);
  }
  return out;
}

function hasData(hourly: HourlyData): boolean {
  return hourly.temperature_2m.some((x) => typeof x === "number");
}

async function fetchJson(url: string, fetchImpl: typeof fetch, timeoutMs: number) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as OpenMeteoResponse;
  if (res.status === 429) throw new Error("Open-Meteo rate limit reached — try again later");
  if (!res.ok || json.error) {
    throw new Error(`Open-Meteo ${res.status}: ${json.reason ?? res.statusText}`);
  }
  return json;
}

export interface FetchWeatherOptions {
  today: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Fetch one day of hourly weather for a resort and summarise it over the ski window.
 * Never throws: failures come back as `status: "error"` so the entry can still be saved.
 */
export async function fetchDayWeather(
  resort: ResortSnapshot,
  date: string,
  window: SkiWindow,
  opts: FetchWeatherOptions,
): Promise<WeatherCapture> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const request = {
    latitude: resort.latitude,
    longitude: resort.longitude,
    elevation: resort.elevationM,
    date,
    timezone: "auto",
  };
  let source = chooseSource(date, opts.today);
  try {
    let json: OpenMeteoResponse | null = null;
    let hourly: HourlyData | null = null;
    let archiveError: unknown = null;
    if (source === "archive") {
      try {
        json = await fetchJson(buildUrl(source, resort, date), fetchImpl, timeoutMs);
        hourly = parseHourly(json);
      } catch (e) {
        archiveError = e;
      }
    }
    if (!hourly || !hasData(hourly)) {
      // Archive empty for this date yet, or unavailable (e.g. rate-limited): the forecast
      // API keeps ~3 months of past model data, so use that when the date is in range.
      if (source === "archive" && daysBetween(date, opts.today) > FORECAST_PAST_DAYS) {
        throw archiveError ?? new Error("No weather data available for that date");
      }
      source = "forecast";
      json = await fetchJson(buildUrl(source, resort, date), fetchImpl, timeoutMs);
      hourly = parseHourly(json);
    }
    if (!hasData(hourly)) throw new Error("No weather data available for that date yet");
    return {
      status: "ok",
      source,
      fetchedAt: new Date().toISOString(),
      request: { ...request, timezone: json?.timezone ?? "auto" },
      elevationUsed: json?.elevation,
      hourly,
      summary: summarizeWeather(hourly, window),
    };
  } catch (e) {
    const msg =
      e instanceof Error
        ? e.name === "TimeoutError"
          ? "Weather service timed out"
          : e.message
        : "Unknown weather error";
    return { status: "error", source, fetchedAt: new Date().toISOString(), error: msg, request };
  }
}
