import { COMFORT_DELTA, type Comfort, type LogEntry, type WeatherSummary } from "../types";

export const FEATURE_KEYS = [
  "apparentAvg",
  "windMax",
  "sunshineHours",
  "precipSum",
  "cloudAvg",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type Features = Record<FeatureKey, number | null>;

/** How much each feature matters when judging "similar weather". */
export const FEATURE_WEIGHTS: Record<FeatureKey, number> = {
  apparentAvg: 1,
  windMax: 0.6,
  sunshineHours: 0.4,
  precipSum: 0.3,
  cloudAvg: 0.2,
};

export const FEATURE_LABEL: Record<FeatureKey, string> = {
  apparentAvg: "feels-like temperature",
  windMax: "wind",
  sunshineHours: "sunshine",
  precipSum: "precipitation",
  cloudAvg: "cloud cover",
};

export function featuresOf(s: WeatherSummary): Features {
  return {
    apparentAvg: s.apparentAvg,
    windMax: s.windMax,
    sunshineHours: s.sunshineHours,
    precipSum: s.precipSum,
    cloudAvg: s.cloudAvg,
  };
}

/** Weight of a past day as evidence: "just right" days are the target. */
export const COMFORT_WEIGHT: Record<Comfort, number> = {
  just_right: 1,
  slightly_cold: 0.6,
  slightly_warm: 0.6,
  much_too_cold: 0.35,
  much_too_warm: 0.35,
};

/**
 * The warmth score that *would* have felt just right that day:
 * too cold → needed more, too warm → needed less.
 */
export function correctedScore(e: Pick<LogEntry, "warmthScore" | "comfort">, stepPoints: number) {
  return e.warmthScore - COMFORT_DELTA[e.comfort] * stepPoints;
}

export interface Scaler {
  mean: Record<FeatureKey, number>;
  std: Record<FeatureKey, number>;
}

export function fitScaler(rows: Features[]): Scaler {
  const mean = {} as Record<FeatureKey, number>;
  const std = {} as Record<FeatureKey, number>;
  for (const k of FEATURE_KEYS) {
    const v = rows.map((r) => r[k]).filter((x): x is number => x !== null);
    const m = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
    const sd = v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)) : 0;
    mean[k] = m;
    // Floor the spread so a feature with near-identical values can't dominate distances.
    const floor: Record<FeatureKey, number> = {
      apparentAvg: 2,
      windMax: 5,
      sunshineHours: 1,
      precipSum: 1,
      cloudAvg: 15,
    };
    std[k] = Math.max(sd, floor[k]);
  }
  return { mean, std };
}

export function z(f: Features, k: FeatureKey, s: Scaler): number {
  const v = f[k];
  return v === null ? 0 : (v - s.mean[k]) / s.std[k];
}

/** Weighted Euclidean distance in standardised feature space (0 = identical). */
export function distance(a: Features, b: Features, s: Scaler): number {
  let sum = 0;
  let wsum = 0;
  for (const k of FEATURE_KEYS) {
    const w = FEATURE_WEIGHTS[k];
    sum += w * (z(a, k, s) - z(b, k, s)) ** 2;
    wsum += w;
  }
  return Math.sqrt(sum / wsum);
}
