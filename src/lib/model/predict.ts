import { itemHistory } from "../history";
import {
  ACTIVITY_LABEL,
  COMFORT_LABEL,
  type Activity,
  type Clothing,
  type LogEntry,
  type Settings,
  type WeatherSummary,
} from "../types";
import { baselineScore } from "./baseline";
import {
  COMFORT_WEIGHT,
  correctedScore,
  distance,
  featuresOf,
  fitScaler,
  z,
  type Features,
} from "./features";
import { adjustKit, genericKit } from "./kit";

export interface SimilarDay {
  entry: LogEntry;
  distance: number;
  corrected: number;
}

export interface Prediction {
  activity: Activity;
  phase: 1 | 2;
  /** Usable entries for this activity (weather available). */
  n: number;
  threshold: number;
  targetScore: number;
  baseline: number;
  knn?: number;
  ridge?: number;
  confidence: { level: "low" | "medium" | "high"; score: number };
  kit: Clothing;
  kitScore: number;
  changes: string[];
  anchor?: { id: string; date: string };
  similar: SimilarDay[];
  explanation: string[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Entries usable for learning: right activity, weather summary present. */
export function trainingSet(entries: LogEntry[], activity: Activity) {
  return entries.filter(
    (e) => e.activity === activity && e.weather.status === "ok" && e.weather.summary,
  ) as (LogEntry & { weather: { summary: WeatherSummary } })[];
}

/** Solve a small linear system (Gaussian elimination with partial pivoting). */
export function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/**
 * Weighted ridge regression: corrected score ~ b0 + b1·z(apparent) + b2·z(wind).
 * The intercept is not penalised. Returns the coefficients.
 */
export function fitRidge(
  rows: { x: [number, number]; y: number; w: number }[],
  lambda = 1,
): [number, number, number] | null {
  if (rows.length < 3) return null;
  const XtX = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const Xty = [0, 0, 0];
  for (const { x, y, w } of rows) {
    const v = [1, x[0], x[1]];
    for (let i = 0; i < 3; i++) {
      Xty[i] += w * v[i] * y;
      for (let j = 0; j < 3; j++) XtX[i][j] += w * v[i] * v[j];
    }
  }
  XtX[1][1] += lambda;
  XtX[2][2] += lambda;
  const b = solve(XtX, Xty);
  return b ? [b[0], b[1], b[2]] : null;
}

function describeWeather(f: Features): string {
  const parts: string[] = [];
  if (f.apparentAvg !== null) parts.push(`feels like ${r1(f.apparentAvg)} °C on average`);
  if (f.windMax !== null) parts.push(`wind up to ${Math.round(f.windMax)} km/h`);
  if (f.sunshineHours !== null) parts.push(`${r1(f.sunshineHours)} h of sun`);
  if ((f.precipSum ?? 0) > 0.2) parts.push(`${r1(f.precipSum!)} mm precipitation`);
  return parts.join(", ");
}

export interface PredictOptions {
  k?: number;
}

export function predict(
  forecast: WeatherSummary,
  activity: Activity,
  entries: LogEntry[],
  settings: Settings,
  opts: PredictOptions = {},
): Prediction {
  const f = featuresOf(forecast);
  const data = trainingSet(entries, activity);
  const n = data.length;
  const threshold = settings.learnThreshold;
  const step = settings.comfortStepPoints;
  const history = itemHistory(entries.filter((e) => e.activity === activity));
  const baseline = baselineScore(f, activity, settings);
  const explanation: string[] = [`Forecast for the ski window: ${describeWeather(f)}.`];

  // Similar days are shown in both phases.
  const rowsF = data.map((e) => featuresOf(e.weather.summary));
  const scaler = fitScaler([...rowsF, f]);
  const ranked: SimilarDay[] = data
    .map((e, i) => ({ entry: e, distance: distance(f, rowsF[i], scaler), corrected: correctedScore(e, step) }))
    .sort((a, b) => a.distance - b.distance);
  const similar = ranked.slice(0, 3);

  if (n < threshold) {
    const { kit, score, changes } = genericKit(baseline, settings, history);
    explanation.push(
      `Not enough ${ACTIVITY_LABEL[activity].toLowerCase()} data yet (${n} of ${threshold} entries), so this uses a simple rule: about ${baseline} warmth points for this feels-like temperature and wind${activity === "touring" ? ", minus a bit because touring uphill keeps you warm" : ""}.`,
    );
    if (similar.length) {
      const s = similar[0];
      explanation.push(
        `Your most similar logged day was ${s.entry.date} (${COMFORT_LABEL[s.entry.comfort].toLowerCase()} at ${s.entry.warmthScore} points).`,
      );
    }
    return {
      activity,
      phase: 1,
      n,
      threshold,
      targetScore: baseline,
      baseline,
      confidence: { level: "low", score: 0.15 },
      kit,
      kitScore: score,
      changes,
      similar,
      explanation,
    };
  }

  // ---- Phase 2: learn from my own days ----
  const k = Math.min(opts.k ?? 5, n);
  const neighbours = ranked.slice(0, k);
  let wsum = 0;
  let acc = 0;
  for (const nb of neighbours) {
    const w = COMFORT_WEIGHT[nb.entry.comfort] / (nb.distance + 0.25);
    wsum += w;
    acc += w * nb.corrected;
  }
  const knn = acc / wsum;

  const coef = fitRidge(
    data.map((e, i) => ({
      x: [z(rowsF[i], "apparentAvg", scaler), z(rowsF[i], "windMax", scaler)],
      y: correctedScore(e, step),
      w: COMFORT_WEIGHT[e.comfort],
    })),
  );
  const ridge = coef
    ? coef[0] + coef[1] * z(f, "apparentAvg", scaler) + coef[2] * z(f, "windMax", scaler)
    : undefined;

  const nearest = neighbours[0].distance;
  // When the forecast is unlike anything logged, trust the smooth regression more than neighbours.
  const knnWeight = ridge === undefined ? 1 : nearest > 1.5 ? 0.4 : 0.65;
  const target = r1(knnWeight * knn + (1 - knnWeight) * (ridge ?? knn));

  // Confidence: data volume, how close the nearest day is, and how much neighbours agree.
  const mean = neighbours.reduce((a, b) => a + b.corrected, 0) / k;
  const sd = Math.sqrt(neighbours.reduce((a, b) => a + (b.corrected - mean) ** 2, 0) / k);
  const cScore =
    0.35 * Math.min(1, n / (2 * threshold)) +
    0.35 * Math.exp(-nearest) +
    0.3 * (1 - Math.min(1, sd / (2 * step || 4)));
  const level = cScore >= 0.7 ? "high" : cScore >= 0.45 ? "medium" : "low";

  // Kit: start from the closest "just right" day and nudge it toward the target.
  const anchorDay =
    neighbours.find((nb) => nb.entry.comfort === "just_right") ??
    ranked.find((nb) => nb.entry.comfort === "just_right") ??
    neighbours[0];
  const { kit, score, changes } = adjustKit(anchorDay.entry.clothing, target, settings, history);

  const corrections = neighbours.filter((nb) => nb.entry.comfort !== "just_right");
  explanation.push(
    `Based on your ${n} ${ACTIVITY_LABEL[activity].toLowerCase()} entries, the ${k} most similar days point to about ${r1(knn)} warmth points` +
      (ridge !== undefined ? `, and the trend across all days to about ${r1(ridge)}` : "") +
      `. Target: ${target} points.`,
  );
  if (corrections.length) {
    explanation.push(
      `${corrections.length} of those days weren't just right, so their scores were shifted ${step} points per comfort step in the direction that would have fixed it.`,
    );
  }
  explanation.push(
    `Starting from ${anchorDay.entry.date} (${COMFORT_LABEL[anchorDay.entry.comfort].toLowerCase()}, ${anchorDay.entry.warmthScore} points)` +
      (changes.length ? ` with ${changes.length} adjustment${changes.length > 1 ? "s" : ""}.` : ", which already matches the target."),
  );
  if (nearest > 1.5) explanation.push("This forecast is unlike any day you've logged, so treat it as a rough guide.");

  return {
    activity,
    phase: 2,
    n,
    threshold,
    targetScore: target,
    baseline,
    knn: r1(knn),
    ridge: ridge === undefined ? undefined : r1(ridge),
    confidence: { level, score: Math.round(cScore * 100) / 100 },
    kit,
    kitScore: score,
    changes,
    anchor: { id: anchorDay.entry.id, date: anchorDay.entry.date },
    similar,
    explanation,
  };
}
