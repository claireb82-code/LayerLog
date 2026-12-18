import type { ItemUse } from "../history";
import {
  SLOT_LABEL,
  WARMTHS,
  type Clothing,
  type Settings,
  type Slot,
  type Warmth,
} from "../types";
import { warmthScore } from "../warmth";
import { REFERENCE_KIT } from "./baseline";

const clone = (c: Clothing): Clothing => structuredClone(c);

interface Change {
  kit: Clothing;
  text: string;
}

const GENERIC: Partial<Record<Slot, string>> = {
  mid: "mid layer (fleece)",
  insulation: "insulated jacket",
  extras: "neck gaiter",
  legsBase: "base-layer leggings",
  head: "warm hat / helmet liner",
};

function nameFor(slot: Slot, history?: Record<Slot, ItemUse[]>): { item: string; warmth: Warmth } {
  const used = history?.[slot]?.[0];
  return used ? { item: used.item, warmth: used.warmth } : { item: GENERIC[slot] ?? SLOT_LABEL[slot], warmth: "medium" };
}

/** Candidate one-step changes that make a kit warmer. */
function warmerSteps(kit: Clothing, history?: Record<Slot, ItemUse[]>): Change[] {
  const out: Change[] = [];
  for (const slot of ["mid", "insulation", "legsBase", "head", "extras"] as Slot[]) {
    if (kit[slot].length === 0) {
      const k = clone(kit);
      const it = nameFor(slot, history);
      k[slot] = [it];
      out.push({ kit: k, text: `Add ${SLOT_LABEL[slot].toLowerCase()}: ${it.item}` });
    }
  }
  for (const slot of ["insulation", "mid", "gloves", "legsShell", "base"] as Slot[]) {
    const first = kit[slot][0];
    if (!first) continue;
    const i = WARMTHS.indexOf(first.warmth);
    if (i < WARMTHS.length - 1) {
      const k = clone(kit);
      k[slot][0] = { ...first, warmth: WARMTHS[i + 1] };
      out.push({ kit: k, text: `Warmer ${SLOT_LABEL[slot].toLowerCase()} (${WARMTHS[i + 1]} instead of ${first.warmth})` });
    }
  }
  return out;
}

/** Candidate one-step changes that make a kit cooler. */
function coolerSteps(kit: Clothing): Change[] {
  const out: Change[] = [];
  for (const slot of ["insulation", "mid", "extras", "legsBase"] as Slot[]) {
    const last = kit[slot][kit[slot].length - 1];
    if (!last) continue;
    const k = clone(kit);
    k[slot] = k[slot].slice(0, -1);
    out.push({ kit: k, text: `Leave out ${SLOT_LABEL[slot].toLowerCase()}: ${last.item}` });
  }
  for (const slot of ["insulation", "mid", "gloves", "base", "legsShell"] as Slot[]) {
    const first = kit[slot][0];
    if (!first) continue;
    const i = WARMTHS.indexOf(first.warmth);
    if (i > 0) {
      const k = clone(kit);
      k[slot][0] = { ...first, warmth: WARMTHS[i - 1] };
      out.push({ kit: k, text: `Lighter ${SLOT_LABEL[slot].toLowerCase()} (${WARMTHS[i - 1]} instead of ${first.warmth})` });
    }
  }
  return out;
}

/**
 * Greedily adjust a starting kit towards a target warmth score, one change at a
 * time, stopping when no change gets closer. Returns the kit and the changes made.
 */
export function adjustKit(
  start: Clothing,
  target: number,
  settings: Settings,
  history?: Record<Slot, ItemUse[]>,
  maxSteps = 4,
): { kit: Clothing; score: number; changes: string[] } {
  let kit = clone(start);
  let score = warmthScore(kit, settings);
  const changes: string[] = [];
  for (let step = 0; step < maxSteps; step++) {
    const gap = target - score;
    if (Math.abs(gap) < 0.75) break;
    const candidates = gap > 0 ? warmerSteps(kit, history) : coolerSteps(kit);
    let best: { c: Change; s: number } | null = null;
    for (const c of candidates) {
      const s = warmthScore(c.kit, settings);
      if (!best || Math.abs(target - s) < Math.abs(target - best.s)) best = { c, s };
    }
    if (!best || Math.abs(target - best.s) >= Math.abs(gap)) break;
    kit = best.c.kit;
    score = best.s;
    changes.push(best.c.text);
  }
  return { kit, score, changes };
}

/** Phase-1 kit: start from a plain reference kit (named after your own items where known). */
export function genericKit(
  target: number,
  settings: Settings,
  history?: Record<Slot, ItemUse[]>,
): { kit: Clothing; score: number; changes: string[] } {
  const start = clone(REFERENCE_KIT);
  if (history) {
    for (const slot of Object.keys(start) as Slot[]) {
      if (start[slot].length && history[slot]?.[0]) start[slot] = [{ ...nameFor(slot, history) }];
    }
  }
  return adjustKit(start, target, settings, history, 6);
}
