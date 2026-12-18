import { describe, expect, it } from "vitest";
import { demoEntries } from "../demo";
import { baselineScore } from "../model/baseline";
import { correctedScore, distance, fitScaler, type Features } from "../model/features";
import { adjustKit } from "../model/kit";
import { fitRidge, predict, solve } from "../model/predict";
import { DEFAULT_SETTINGS, emptyClothing, type LogEntry, type WeatherSummary } from "../types";
import { warmthScore } from "../warmth";

const RESORTS = [{ id: "r1", name: "Test", latitude: 46.8, longitude: 9.8, elevationM: 2300 }];

function summary(apparentAvg: number, windMax = 15, sunshineHours = 4): WeatherSummary {
  return {
    hours: 7, tempMin: apparentAvg, tempAvg: apparentAvg + 2, tempMax: apparentAvg + 4,
    apparentMin: apparentAvg - 2, apparentAvg, apparentMax: apparentAvg + 2,
    windAvg: windMax / 2, windMax, gustMax: windMax * 1.6, precipSum: 0, snowfallSum: 0,
    cloudAvg: 30, sunshineHours, humidityAvg: 60,
  };
}

describe("correctedScore", () => {
  it("pushes too-cold days up and too-warm days down", () => {
    expect(correctedScore({ warmthScore: 10, comfort: "just_right" }, 2)).toBe(10);
    expect(correctedScore({ warmthScore: 10, comfort: "slightly_cold" }, 2)).toBe(12);
    expect(correctedScore({ warmthScore: 10, comfort: "much_too_cold" }, 2)).toBe(14);
    expect(correctedScore({ warmthScore: 10, comfort: "much_too_warm" }, 2)).toBe(6);
  });
});

describe("baselineScore", () => {
  const f = (a: number, w = 10): Features => ({ apparentAvg: a, windMax: w, sunshineHours: 0, precipSum: 0, cloudAvg: 50 });
  it("asks for more warmth when colder and windier", () => {
    expect(baselineScore(f(-15), "piste", DEFAULT_SETTINGS)).toBeGreaterThan(baselineScore(f(0), "piste", DEFAULT_SETTINGS));
    expect(baselineScore(f(-5, 50), "piste", DEFAULT_SETTINGS)).toBeGreaterThan(baselineScore(f(-5, 10), "piste", DEFAULT_SETTINGS));
  });
  it("asks for less when touring", () => {
    expect(baselineScore(f(-5), "touring", DEFAULT_SETTINGS)).toBeLessThan(baselineScore(f(-5), "piste", DEFAULT_SETTINGS));
  });
  it("scales with user settings", () => {
    const doubled = { ...DEFAULT_SETTINGS, slotPoints: Object.fromEntries(Object.entries(DEFAULT_SETTINGS.slotPoints).map(([k, v]) => [k, v * 2])) as typeof DEFAULT_SETTINGS.slotPoints };
    expect(baselineScore(f(-5), "piste", doubled)).toBeCloseTo(baselineScore(f(-5), "piste", DEFAULT_SETTINGS) * 2, 0);
  });
});

describe("distance", () => {
  it("is zero for identical weather and grows with difference", () => {
    const a: Features = { apparentAvg: -5, windMax: 20, sunshineHours: 3, precipSum: 0, cloudAvg: 40 };
    const b = { ...a, apparentAvg: -15 };
    const s = fitScaler([a, b]);
    expect(distance(a, a, s)).toBe(0);
    expect(distance(a, b, s)).toBeGreaterThan(distance(a, { ...a, apparentAvg: -7 }, s));
  });
});

describe("linear algebra", () => {
  it("solves a 3x3 system", () => {
    const x = solve([[2, 1, -1], [-3, -1, 2], [-2, 1, 2]], [8, -11, -3])!;
    expect(x[0]).toBeCloseTo(2);
    expect(x[1]).toBeCloseTo(3);
    expect(x[2]).toBeCloseTo(-1);
  });
  it("ridge recovers a clean linear trend", () => {
    const rows = Array.from({ length: 30 }, (_, i) => {
      const x: [number, number] = [(i - 15) / 5, ((i * 7) % 11) / 5 - 1];
      return { x, y: 10 - 2 * x[0] + 0.5 * x[1], w: 1 };
    });
    const b = fitRidge(rows, 0.001)!;
    expect(b[0]).toBeCloseTo(10, 1);
    expect(b[1]).toBeCloseTo(-2, 1);
    expect(b[2]).toBeCloseTo(0.5, 1);
  });
});

describe("adjustKit", () => {
  const start = { ...emptyClothing(), base: [{ item: "merino", warmth: "medium" as const }], shell: [{ item: "shell", warmth: "medium" as const }] };
  it("adds warmth toward a higher target", () => {
    const r = adjustKit(start, warmthScore(start, DEFAULT_SETTINGS) + 4, DEFAULT_SETTINGS);
    expect(r.score).toBeGreaterThan(warmthScore(start, DEFAULT_SETTINGS));
    expect(r.changes.length).toBeGreaterThan(0);
  });
  it("leaves a kit alone when it already matches", () => {
    const r = adjustKit(start, warmthScore(start, DEFAULT_SETTINGS), DEFAULT_SETTINGS);
    expect(r.changes).toEqual([]);
  });
});

describe("predict", () => {
  it("phase 1 below the threshold, with similar days", () => {
    const entries = demoEntries(RESORTS, 6, 1, DEFAULT_SETTINGS, "2026-02-01");
    const p = predict(summary(-8), "piste", entries, DEFAULT_SETTINGS);
    expect(p.phase).toBe(1);
    expect(p.confidence.level).toBe("low");
    expect(p.similar.length).toBeLessThanOrEqual(3);
    expect(p.explanation.join(" ")).toMatch(/Not enough/);
  });

  it("phase 2 learns that colder forecasts need more warmth", () => {
    const entries = demoEntries(RESORTS, 80, 7, DEFAULT_SETTINGS, "2026-02-01").map(
      (e): LogEntry => ({ ...e, activity: "piste" }),
    );
    const cold = predict(summary(-18, 30, 1), "piste", entries, DEFAULT_SETTINGS);
    const mild = predict(summary(2, 10, 6), "piste", entries, DEFAULT_SETTINGS);
    expect(cold.phase).toBe(2);
    expect(cold.targetScore).toBeGreaterThan(mild.targetScore);
    expect(cold.similar).toHaveLength(3);
    expect(cold.anchor).toBeDefined();
    expect(["low", "medium", "high"]).toContain(cold.confidence.level);
  });

  it("keeps piste and touring separate", () => {
    const entries = demoEntries(RESORTS, 40, 3, DEFAULT_SETTINGS, "2026-02-01").map(
      (e): LogEntry => ({ ...e, activity: "piste" }),
    );
    const p = predict(summary(-5), "touring", entries, DEFAULT_SETTINGS);
    expect(p.n).toBe(0);
    expect(p.phase).toBe(1);
    expect(p.similar).toHaveLength(0);
  });

  it("ignores entries whose weather failed to load", () => {
    const entries = demoEntries(RESORTS, 5, 2, DEFAULT_SETTINGS, "2026-02-01").map(
      (e): LogEntry => ({ ...e, activity: "piste", weather: { status: "error", error: "x" } }),
    );
    expect(predict(summary(-5), "piste", entries, DEFAULT_SETTINGS).n).toBe(0);
  });
});
