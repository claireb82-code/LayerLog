import { DEFAULT_SETTINGS, type Activity, type Clothing, type Settings } from "../types";
import { warmthScore } from "../warmth";
import type { Features } from "./features";

/** A plain "mild day" piste kit, used to translate rule points into the user's own point scale. */
export const REFERENCE_KIT: Clothing = {
  base: [{ item: "base layer", warmth: "medium" }],
  mid: [],
  insulation: [],
  shell: [{ item: "shell jacket", warmth: "medium" }],
  legsBase: [{ item: "leggings", warmth: "medium" }],
  legsShell: [{ item: "ski pants", warmth: "medium" }],
  gloves: [{ item: "gloves", warmth: "medium" }],
  head: [{ item: "helmet liner", warmth: "medium" }],
  extras: [],
};

/**
 * Rule-based warmth target (Phase 1). Written in default-settings points, then
 * rescaled to the current settings so it stays comparable to logged scores.
 *
 *   piste:   8 points at 0 °C feels-like, +0.35 per degree colder
 *   wind:    +0.04 per km/h of max wind above 20 km/h (lift exposure)
 *   sun:     −0.15 per hour of sunshine
 *   wet:     +0.5 if > 1 mm precipitation
 *   touring: −3 (you generate a lot of heat going uphill)
 */
export function baselineScore(f: Features, activity: Activity, settings: Settings): number {
  const apparent = f.apparentAvg ?? 0;
  let pts = 8 - 0.35 * apparent;
  pts += 0.04 * Math.max(0, (f.windMax ?? 0) - 20);
  pts -= 0.15 * (f.sunshineHours ?? 0);
  if ((f.precipSum ?? 0) > 1) pts += 0.5;
  if (activity === "touring") pts -= 3;
  pts = Math.min(18, Math.max(3, pts));
  const scale = warmthScore(REFERENCE_KIT, settings) / warmthScore(REFERENCE_KIT, DEFAULT_SETTINGS);
  return Math.round(pts * (Number.isFinite(scale) && scale > 0 ? scale : 1) * 10) / 10;
}
