import { getKV } from "./kv";
import { migrateEntry, migrateResort, migrateSettings, migrateUser } from "../migrations";
import { SEED_RESORTS } from "../seedResorts";
import type { ResortInput, SettingsInput } from "../schemas";
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_SETTINGS,
  type LogEntry,
  type Resort,
  type Settings,
  type User,
} from "../types";
import { warmthScore } from "../warmth";

export const KEYS = {
  user: (id: string) => `user:${id}`,
  userByEmail: (email: string) => `user-email:${normalizeEmail(email)}`,
  users: "users:all",
  entry: (id: string) => `entry:${id}`,
  entriesByDate: (userId: string) => `entries:by-date:${userId}`,
  /** Pre-accounts index (schema v1). Only read by migration/claiming. */
  legacyEntriesByDate: "entries:by-date",
  resort: (id: string) => `resort:${id}`,
  resorts: "resorts:all",
  settings: (userId: string) => `settings:${userId}`,
  /** Pre-accounts global settings (schema v1). */
  legacySettings: "settings",
  loginAttempts: (email: string) => `ratelimit:login:${normalizeEmail(email)}`,
};

export const normalizeEmail = (e: string) => e.trim().toLowerCase();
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

// ---------- users ----------

export async function getUser(id: string): Promise<User | null> {
  const doc = parse(await getKV().get(KEYS.user(id)));
  return doc ? migrateUser(doc).user : null;
}

export async function getUserByEmail(email: string): Promise<User | null> {
  const id = await getKV().get(KEYS.userByEmail(email));
  return id ? getUser(id) : null;
}

export async function listUsers(): Promise<User[]> {
  const kv = getKV();
  const ids = await kv.smembers(KEYS.users);
  const docs = await kv.mget(ids.map(KEYS.user));
  return docs.map(parse).filter((d): d is Record<string, unknown> => d !== null).map((d) => migrateUser(d).user);
}

export class EmailTakenError extends Error {
  constructor() {
    super("An account with that email already exists");
    this.name = "EmailTakenError";
  }
}

/** Create a user. The email→id key is claimed atomically so two sign-ups can't share an email. */
export async function createUser(input: { email: string; name?: string; passwordHash: string }): Promise<User> {
  const kv = getKV();
  const user: User = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: newId(),
    email: normalizeEmail(input.email),
    name: input.name?.trim() || undefined,
    passwordHash: input.passwordHash,
    sessionEpoch: 0,
    createdAt: now(),
    updatedAt: now(),
  };
  if (!(await kv.setnx(KEYS.userByEmail(user.email), user.id))) throw new EmailTakenError();
  await kv.set(KEYS.user(user.id), JSON.stringify(user));
  await kv.sadd(KEYS.users, user.id);
  return user;
}

/** Set a new password hash and sign out every existing session for this user. */
export async function setPassword(userId: string, passwordHash: string): Promise<User> {
  const user = await getUser(userId);
  if (!user) throw new Error("User not found");
  const updated: User = { ...user, passwordHash, sessionEpoch: user.sessionEpoch + 1, updatedAt: now() };
  await getKV().set(KEYS.user(userId), JSON.stringify(updated));
  return updated;
}

/** Count a failed login for an email; returns attempts in the current 15-minute window. */
export const countLoginFailure = (email: string) => getKV().incr(KEYS.loginAttempts(email), 15 * 60);
export async function loginFailures(email: string): Promise<number> {
  return Number((await getKV().get(KEYS.loginAttempts(email))) ?? 0);
}
export const clearLoginFailures = (email: string) => getKV().del(KEYS.loginAttempts(email));

// ---------- settings (per user) ----------

export async function getSettings(userId: string): Promise<Settings> {
  const doc = parse(await getKV().get(KEYS.settings(userId)));
  if (!doc) return structuredClone({ ...DEFAULT_SETTINGS, schemaVersion: CURRENT_SCHEMA_VERSION });
  return migrateSettings(doc).settings;
}

/** Save settings and recompute this user's stored warmth scores with the new points. */
export async function saveSettings(userId: string, input: SettingsInput): Promise<{ rescored: number }> {
  const settings: Settings = { schemaVersion: CURRENT_SCHEMA_VERSION, ...input };
  const kv = getKV();
  await kv.set(KEYS.settings(userId), JSON.stringify(settings));
  let rescored = 0;
  for (const e of await listEntries(userId)) {
    const score = warmthScore(e.clothing, settings);
    if (score !== e.warmthScore) {
      await kv.set(KEYS.entry(e.id), JSON.stringify({ ...e, warmthScore: score }));
      rescored++;
    }
  }
  return { rescored };
}

// ---------- resorts (shared by everyone) ----------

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

// ---------- entries (per user) ----------

async function loadEntries(ids: string[]): Promise<LogEntry[]> {
  const kv = getKV();
  const out: LogEntry[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const docs = await kv.mget(ids.slice(i, i + 100).map(KEYS.entry));
    for (const d of docs) {
      const doc = parse(d);
      if (doc) out.push(migrateEntry(doc).entry);
    }
  }
  return out;
}

/** A user's entries, newest date first, migrated to the current schema. */
export async function listEntries(userId: string): Promise<LogEntry[]> {
  const ids = await getKV().zrevrangeAll(KEYS.entriesByDate(userId));
  return (await loadEntries(ids)).filter((e) => e.userId === userId);
}

/** An entry, only if it belongs to this user. */
export async function getEntry(userId: string, id: string): Promise<LogEntry | null> {
  const doc = parse(await getKV().get(KEYS.entry(id)));
  if (!doc) return null;
  const entry = migrateEntry(doc).entry;
  return entry.userId === userId ? entry : null;
}

export async function putEntry(entry: LogEntry): Promise<void> {
  if (!entry.userId) throw new Error("Entry has no owner");
  const kv = getKV();
  const existingDoc = parse(await kv.get(KEYS.entry(entry.id)));
  if (existingDoc) {
    const prev = migrateEntry(existingDoc).entry;
    if (prev.userId && prev.userId !== entry.userId) throw new Error("Entry belongs to another user");
  }
  await kv.set(KEYS.entry(entry.id), JSON.stringify(entry));
  // zadd updates the score in place if the date changed.
  await kv.zadd(KEYS.entriesByDate(entry.userId), dateScore(entry.date), entry.id);
}

export async function deleteEntry(userId: string, id: string): Promise<boolean> {
  const entry = await getEntry(userId, id);
  if (!entry) return false;
  const kv = getKV();
  await kv.zrem(KEYS.entriesByDate(userId), id);
  await kv.del(KEYS.entry(id));
  return true;
}

// ---------- maintenance ----------

/**
 * Assign pre-accounts data (legacy global index and settings) to a user.
 * Used once after upgrading from schema v1: `npm run users -- claim <email>`.
 */
export async function claimLegacyData(userId: string): Promise<{ entries: number; settings: boolean }> {
  const kv = getKV();
  let entries = 0;
  for (const id of await kv.zrevrangeAll(KEYS.legacyEntriesByDate)) {
    const doc = parse(await kv.get(KEYS.entry(id)));
    if (doc) {
      const e = migrateEntry(doc).entry;
      if (!e.userId) {
        await kv.set(KEYS.entry(id), JSON.stringify({ ...e, userId }));
        await kv.zadd(KEYS.entriesByDate(userId), dateScore(e.date), id);
        entries++;
      }
    }
    await kv.zrem(KEYS.legacyEntriesByDate, id);
  }
  let settings = false;
  const legacy = parse(await kv.get(KEYS.legacySettings));
  if (legacy && !(await kv.get(KEYS.settings(userId)))) {
    await kv.set(KEYS.settings(userId), JSON.stringify(migrateSettings(legacy).settings));
    await kv.del(KEYS.legacySettings);
    settings = true;
  }
  return { entries, settings };
}

/** Rewrite every stored document at the current schema version. */
export async function migrateAll(): Promise<{ entries: number; resorts: number; settings: number; users: number }> {
  const kv = getKV();
  const r = { entries: 0, resorts: 0, settings: 0, users: 0 };
  const users = await kv.smembers(KEYS.users);
  const entryIds = new Set(await kv.zrevrangeAll(KEYS.legacyEntriesByDate));
  for (const u of users) for (const id of await kv.zrevrangeAll(KEYS.entriesByDate(u))) entryIds.add(id);
  for (const id of entryIds) {
    const doc = parse(await kv.get(KEYS.entry(id)));
    if (!doc) continue;
    const { entry, changed } = migrateEntry(doc);
    if (changed) {
      await kv.set(KEYS.entry(id), JSON.stringify(entry));
      r.entries++;
    }
  }
  for (const id of await kv.smembers(KEYS.resorts)) {
    const doc = parse(await kv.get(KEYS.resort(id)));
    if (!doc) continue;
    const { resort, changed } = migrateResort(doc);
    if (changed) {
      await kv.set(KEYS.resort(id), JSON.stringify(resort));
      r.resorts++;
    }
  }
  for (const key of [KEYS.legacySettings, ...users.map(KEYS.settings)]) {
    const doc = parse(await kv.get(key));
    if (!doc) continue;
    const { settings, changed } = migrateSettings(doc);
    if (changed) {
      await kv.set(key, JSON.stringify(settings));
      r.settings++;
    }
  }
  for (const id of users) {
    const doc = parse(await kv.get(KEYS.user(id)));
    if (!doc) continue;
    const { user, changed } = migrateUser(doc);
    if (changed) {
      await kv.set(KEYS.user(id), JSON.stringify(user));
      r.users++;
    }
  }
  return r;
}
