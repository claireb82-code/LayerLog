import { SLOTS, type Clothing, type Settings } from "./types";

/** Σ slotPoints[slot] × warmthMultiplier[item.warmth] over every logged item. */
export function warmthScore(clothing: Clothing, settings: Settings): number {
  let total = 0;
  for (const slot of SLOTS) {
    for (const it of clothing[slot] ?? []) {
      if (!it.item.trim()) continue;
      total += settings.slotPoints[slot] * (settings.warmthMultiplier[it.warmth] ?? 1);
    }
  }
  return Math.round(total * 10) / 10;
}
