import { Redis } from "@upstash/redis";
import { promises as fs } from "node:fs";
import path from "node:path";

/** The small slice of Redis this app uses. Values are JSON strings. */
export interface KV {
  get(key: string): Promise<string | null>;
  mget(keys: string[]): Promise<(string | null)[]>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
  zadd(key: string, score: number, member: string): Promise<void>;
  zrem(key: string, member: string): Promise<void>;
  /** All members, highest score first. */
  zrevrangeAll(key: string): Promise<string[]>;
  sadd(key: string, member: string): Promise<void>;
  srem(key: string, member: string): Promise<void>;
  smembers(key: string): Promise<string[]>;
  /** Increment a counter, setting its expiry when first created. Returns the new value. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  /** Set only if the key does not exist. Returns true if it was set. */
  setnx(key: string, value: string): Promise<boolean>;
}

export class StorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "StorageError";
  }
}

function upstashKV(url: string, token: string): KV {
  const r = new Redis({ url, token, automaticDeserialization: false });
  return {
    get: async (k) => (await r.get<string>(k)) ?? null,
    mget: async (keys) => (keys.length ? await r.mget<(string | null)[]>(...keys) : []),
    set: async (k, v) => void (await r.set(k, v)),
    del: async (k) => void (await r.del(k)),
    zadd: async (k, score, member) => void (await r.zadd(k, { score, member })),
    zrem: async (k, m) => void (await r.zrem(k, m)),
    zrevrangeAll: async (k) => (await r.zrange<string[]>(k, 0, -1, { rev: true })).map(String),
    sadd: async (k, m) => void (await r.sadd(k, m)),
    srem: async (k, m) => void (await r.srem(k, m)),
    smembers: async (k) => (await r.smembers<string[]>(k)).map(String),
    incr: async (k, ttl) => {
      const n = await r.incr(k);
      if (n === 1) await r.expire(k, ttl);
      return n;
    },
    setnx: async (k, v) => (await r.set(k, v, { nx: true })) === "OK",
  };
}

type FileDb = {
  strings: Record<string, string>;
  zsets: Record<string, Record<string, number>>;
  sets: Record<string, string[]>;
};

/** Local-development store: one JSON file, same semantics as the Redis calls above. */
export function fileKV(file: string): KV {
  let queue: Promise<unknown> = Promise.resolve();
  const load = async (): Promise<FileDb> => {
    try {
      return JSON.parse(await fs.readFile(file, "utf8")) as FileDb;
    } catch {
      return { strings: {}, zsets: {}, sets: {} };
    }
  };
  const save = async (db: FileDb) => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(db));
  };
  const read = <T>(fn: (db: FileDb) => T) => {
    const p = queue.then(async () => fn(await load()));
    queue = p.catch(() => undefined);
    return p;
  };
  const write = (fn: (db: FileDb) => void) => {
    const p = queue.then(async () => {
      const db = await load();
      fn(db);
      await save(db);
    });
    queue = p.catch(() => undefined);
    return p;
  };
  return {
    get: (k) => read((db) => db.strings[k] ?? null),
    mget: (keys) => read((db) => keys.map((k) => db.strings[k] ?? null)),
    set: (k, v) => write((db) => void (db.strings[k] = v)),
    del: (k) =>
      write((db) => {
        delete db.strings[k];
        delete db.zsets[k];
        delete db.sets[k];
      }),
    zadd: (k, score, m) => write((db) => void ((db.zsets[k] ??= {})[m] = score)),
    zrem: (k, m) => write((db) => void delete db.zsets[k]?.[m]),
    zrevrangeAll: (k) =>
      read((db) =>
        Object.entries(db.zsets[k] ?? {})
          .sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))
          .map(([m]) => m),
      ),
    sadd: (k, m) =>
      write((db) => {
        const s = (db.sets[k] ??= []);
        if (!s.includes(m)) s.push(m);
      }),
    srem: (k, m) => write((db) => void (db.sets[k] = (db.sets[k] ?? []).filter((x) => x !== m))),
    smembers: (k) => read((db) => [...(db.sets[k] ?? [])]),
    // Dev store: counters never expire (fine for local use).
    incr: (k) => {
      let out = 0;
      return write((db) => {
        out = Number(db.strings[k] ?? 0) + 1;
        db.strings[k] = String(out);
      }).then(() => out);
    },
    setnx: (k, v) => {
      let ok = false;
      return write((db) => {
        if (db.strings[k] === undefined) {
          db.strings[k] = v;
          ok = true;
        }
      }).then(() => ok);
    },
  };
}

/** Wrap every call so infrastructure failures surface as one recognisable error type. */
function guarded(kv: KV): KV {
  const out = {} as KV;
  for (const name of Object.keys(kv) as (keyof KV)[]) {
    const fn = kv[name] as (...a: unknown[]) => Promise<unknown>;
    (out as unknown as Record<string, unknown>)[name] = async (...args: unknown[]) => {
      try {
        return await fn(...args);
      } catch (e) {
        throw new StorageError(
          `Storage is unavailable right now (${e instanceof Error ? e.message : String(e)}).`,
          { cause: e },
        );
      }
    };
  }
  return out;
}

let instance: KV | null = null;

export function storageMode(): "redis" | "file" | "missing" {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return "redis";
  if (process.env.NODE_ENV !== "production" || process.env.LAYERLOG_FILE_STORE) return "file";
  return "missing";
}

export function getKV(): KV {
  if (instance) return instance;
  const mode = storageMode();
  if (mode === "redis") {
    instance = guarded(
      upstashKV(
        (process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL)!,
        (process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN)!,
      ),
    );
  } else if (mode === "file") {
    instance = guarded(
      fileKV(process.env.LAYERLOG_FILE_STORE ?? path.join(process.cwd(), ".data", "dev-db.json")),
    );
  } else {
    throw new StorageError(
      "No storage configured: connect Upstash Redis (KV_REST_API_URL / KV_REST_API_TOKEN).",
    );
  }
  return instance;
}
