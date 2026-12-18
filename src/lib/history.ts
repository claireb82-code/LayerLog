import { SLOTS, type LogEntry, type Slot, type Warmth } from "./types";

export interface ItemUse {
  item: string;
  warmth: Warmth;
  count: number;
  lastDate: string;
}

/** Items previously used per slot, most used first; warmth is the most recent one used. */
export function itemHistory(entries: LogEntry[]): Record<Slot, ItemUse[]> {
  const map = Object.fromEntries(SLOTS.map((s) => [s, new Map<string, ItemUse>()])) as Record<
    Slot,
    Map<string, ItemUse>
  >;
  for (const e of entries) {
    for (const s of SLOTS) {
      for (const it of e.clothing[s] ?? []) {
        const key = it.item.trim().toLowerCase();
        if (!key) continue;
        const prev = map[s].get(key);
        if (!prev) map[s].set(key, { item: it.item.trim(), warmth: it.warmth, count: 1, lastDate: e.date });
        else {
          prev.count++;
          if (e.date >= prev.lastDate) {
            prev.lastDate = e.date;
            prev.warmth = it.warmth;
            prev.item = it.item.trim();
          }
        }
      }
    }
  }
  return Object.fromEntries(
    SLOTS.map((s) => [
      s,
      [...map[s].values()].sort((a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate)),
    ]),
  ) as Record<Slot, ItemUse[]>;
}
