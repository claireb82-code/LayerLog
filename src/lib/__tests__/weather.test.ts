import { describe, expect, it, vi } from "vitest";
import { buildUrl, chooseSource, fetchDayWeather } from "../weather/openMeteo";
import { summarizeWeather } from "../weather/summarize";
import { mulberry32, syntheticHourly } from "../demo";

const resort = { name: "Parsenn", latitude: 46.85, longitude: 9.88, elevationM: 2300 };

describe("summarizeWeather", () => {
  it("only uses hours inside the ski window", () => {
    const h = syntheticHourly("2026-01-10", mulberry32(1), { meanTemp: -5, wind: 20, sunny: 1 });
    h.temperature_2m = h.time.map((_, i) => i); // temp == hour
    const s = summarizeWeather(h, { startHour: 9, endHour: 16 });
    expect(s.hours).toBe(7);
    expect(s.tempMin).toBe(9);
    expect(s.tempMax).toBe(15);
    expect(s.tempAvg).toBe(12);
  });
  it("converts sunshine seconds to hours and tolerates nulls", () => {
    const h = syntheticHourly("2026-01-10", mulberry32(1), { meanTemp: -5, wind: 20, sunny: 1 });
    h.sunshine_duration = h.time.map(() => 1800);
    h.wind_gusts_10m = h.time.map(() => null);
    const s = summarizeWeather(h, { startHour: 10, endHour: 14 });
    expect(s.sunshineHours).toBe(2);
    expect(s.gustMax).toBeNull();
  });
});

describe("Open-Meteo client", () => {
  it("uses the archive for older days and forecast for recent ones", () => {
    expect(chooseSource("2026-01-01", "2026-01-20")).toBe("archive");
    expect(chooseSource("2026-01-18", "2026-01-20")).toBe("forecast");
    expect(chooseSource("2026-01-25", "2026-01-20")).toBe("forecast");
  });
  it("passes the resort elevation", () => {
    const u = new URL(buildUrl("archive", resort, "2026-01-01"));
    expect(u.hostname).toBe("archive-api.open-meteo.com");
    expect(u.searchParams.get("elevation")).toBe("2300");
    expect(u.searchParams.get("start_date")).toBe("2026-01-01");
  });
  it("returns a summary on success", async () => {
    const hourly = syntheticHourly("2026-01-10", mulberry32(2), { meanTemp: -5, wind: 20, sunny: 1 });
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ elevation: 2300, timezone: "Europe/Zurich", hourly })));
    const w = await fetchDayWeather(resort, "2026-01-10", { startHour: 9, endHour: 16 }, { today: "2026-02-01", fetchImpl });
    expect(w.status).toBe("ok");
    expect(w.source).toBe("archive");
    expect(w.summary?.hours).toBe(7);
    expect(w.request?.timezone).toBe("Europe/Zurich");
  });
  it("falls back to forecast when the archive is empty", async () => {
    const empty = syntheticHourly("2026-01-10", mulberry32(2), { meanTemp: -5, wind: 20, sunny: 1 });
    empty.temperature_2m = empty.time.map(() => null);
    const full = syntheticHourly("2026-01-10", mulberry32(2), { meanTemp: -5, wind: 20, sunny: 1 });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ hourly: empty })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ hourly: full })));
    const w = await fetchDayWeather(resort, "2026-01-10", { startHour: 9, endHour: 16 }, { today: "2026-01-20", fetchImpl });
    expect(w.status).toBe("ok");
    expect(w.source).toBe("forecast");
  });
  it("reports errors instead of throwing", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: true, reason: "bad" }), { status: 400 }));
    const w = await fetchDayWeather(resort, "2026-01-10", { startHour: 9, endHour: 16 }, { today: "2026-02-01", fetchImpl });
    expect(w.status).toBe("error");
    expect(w.error).toMatch(/bad/);
    const boom = vi.fn(async () => { throw new TypeError("fetch failed"); });
    const w2 = await fetchDayWeather(resort, "2026-01-10", { startHour: 9, endHour: 16 }, { today: "2026-02-01", fetchImpl: boom });
    expect(w2.status).toBe("error");
  });
});

describe("archive failures", () => {
  const ok = () => new Response(JSON.stringify({ hourly: syntheticHourly("2026-01-10", mulberry32(3), { meanTemp: -5, wind: 20, sunny: 1 }) }));
  const limited = () => new Response(JSON.stringify({ error: true, reason: "Daily API request limit exceeded" }), { status: 429 });
  it("falls back to the forecast API for recent-ish dates", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(limited()).mockResolvedValueOnce(ok());
    const w = await fetchDayWeather(resort, "2026-01-10", { startHour: 9, endHour: 16 }, { today: "2026-02-01", fetchImpl });
    expect(w.status).toBe("ok");
    expect(w.source).toBe("forecast");
  });
  it("reports the archive error for old dates", async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(limited());
    const w = await fetchDayWeather(resort, "2025-01-10", { startHour: 9, endHour: 16 }, { today: "2026-02-01", fetchImpl });
    expect(w.status).toBe("error");
    expect(w.error).toMatch(/rate limit/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
