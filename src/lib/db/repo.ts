import { getKV } from "./kv";
import { migrateEntry, migrateResort, migrateSettings } from "../migrations";
import { SEED_RESORTS } from "../seedResorts";
import type { ResortInput, SettingsInput } from "../schemas";
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_SETTINGS,
  type LogEntry,
  type Resort,
  type Settings,
} from "../types";
import { warmthScore } from "../warmth";

export const KEYS = {
  entry: (id: string) => `entry:${id}`,
  entriesByDate: "entries:by-date",
  resort: (id: string) => `resort:${id}`,
  resorts: "resorts:all",
  settings: "settings",
};

export const dateScore = (date: string) => Number(date.replaceAll("-", ""));
export const newId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 16);
const now = () => new Date().toISOString();

function parse(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// ---------- settings ----------

export async function getSettings(): Promise<Settings> {
  const doc = parse(await getKV().get(KEYS.settings));
  if (!doc) return structuredClone(DEFAULT_SETTINGS);
  return migrateSettings(doc).settings;
}

/** Save settings and recompute every entry's stored warmth score with the new points. */
export async function saveSettings(input: SettingsInput): Promise<{ rescored: number }> {
  const settings: Settings = { schemaVersion: CURRENT_SCHEMA_VERSION, ...input };
  const kv = getKV();
  await kv.set(KEYS.settings, JSON.stringify(settings));
  let rescored = 0;
  for (const e of await listEntries()) {
    const score = warmthScore(e.clothing, settings);
    if (score !== e.warmthScore) {
      await kv.set(KEYS.entry(e.id), JSON.stringify({ ...e, warmthScore: score }));
      rescored++;
    }
  }
  return { rescored };
}

// ---------- resorts ----------

export async function ensureSeedResorts(): Promise<void> {
  const kv = getKV();
  if ((await kv.smembers(KEYS.resorts)).length > 0) return;
  for (const r of SEED_RESORTS) {
    const { id, ...input } = r;
    await saveResort(input, id);
  }
}

export async function listResorts(): Promise<Resort[]> {
  await ensureSeedResorts();
  const kv = getKV();
  const ids = await kv.smembers(KEYS.resorts);
  const docs = await kv.mget(ids.map(KEYS.resort));
  return docs
    .map(parse)
    .filter((d): d is Record<string, unknown> => d !== null)
    .map((d) => migrateResort(d).resort)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getResort(id: string): Promise<Resort | null> {
  const doc = parse(await getKV().get(KEYS.resort(id)));
  return doc ? migrateResort(doc).resort : null;
}

export async function saveResort(input: ResortInput, id?: string): Promise<Resort> {
  const kv = getKV();
  const existing = id ? await getResort(id) : null;
  const resort: Resort = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: id ?? newId(),
    ...input,
    createdAt: existing?.createdAt ?? now(),
    updatedAt: now(),
  };
  await kv.set(KEYS.resort(resort.id), JSON.stringify(resort));
  await kv.sadd(KEYS.resorts, resort.id);
  return resort;
}

// ---------- entries ----------

/** All entries, newest date first, migrated to the current schema. */
export async function listEntries(): Promise<LogEntry[]> {
  const kv = getKV();
  const ids = await kv.zrevrangeAll(KEYS.entriesByDate);
  if (ids.length === 0) return [];
  const out: LogEntry[] = [];
  // mget in chunks to keep request bodies small.
  for (let i = 0; i < ids.length; i += 100) {
    const docs = await kv.mget(ids.slice(i, i + 100).map(KEYS.entry));
    for (const d of docs) {
      const doc = parse(d);
      if (doc) out.push(migrateEntry(doc).entry);
    }
  }
  return out;
}

export async function getEntry(id: string): Promise<LogEntry | null> {
  const doc = parse(await getKV().get(KEYS.entry(id)));
  return doc ? migrateEntry(doc).entry : null;
}

export async function putEntry(entry: LogEntry): Promise<void> {
  const kv = getKV();
  const previous = await getEntry(entry.id);
  await kv.set(KEYS.entry(entry.id), JSON.stringify(entry));
  if (previous && previous.date !== entry.date) await kv.zrem(KEYS.entriesByDate, entry.id);
  await kv.zadd(KEYS.entriesByDate, dateScore(entry.date), entry.id);
}

export async function deleteEntry(id: string): Promise<void> {
  const kv = getKV();
  await kv.zrem(KEYS.entriesByDate, id);
  await kv.del(KEYS.entry(id));
}

// ---------- maintenance ----------

/** Rewrite every stored document at the current schema version. */
export async function migrateAll(): Promise<{ entries: number; resorts: number; settings: boolean }> {
  const kv = getKV();
  let entries = 0;
  let resorts = 0;
  for (const id of await kv.zrevrangeAll(KEYS.entriesByDate)) {
    const doc = parse(await kv.get(KEYS.entry(id)));
    if (!doc) continue;
    const { entry, changed } = migrateEntry(doc);
    if (changed) {
      await kv.set(KEYS.entry(id), JSON.stringify(entry));
      entries++;
    }
  }
  for (const id of await kv.smembers(KEYS.resorts)) {
    const doc = parse(await kv.get(KEYS.resort(id)));
    if (!doc) continue;
    const { resort, changed } = migrateResort(doc);
    if (changed) {
      await kv.set(KEYS.resort(id), JSON.stringify(resort));
      resorts++;
    }
  }
  const sdoc = parse(await kv.get(KEYS.settings));
  let settings = false;
  if (sdoc) {
    const r = migrateSettings(sdoc);
    if (r.changed) {
      await kv.set(KEYS.settings, JSON.stringify(r.settings));
      settings = true;
    }
  }
  return { entries, resorts, settings };
}
