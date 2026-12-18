/**
 * Schema migrations for stored documents.
 *
 * Every stored document has a `schemaVersion`. To change a document's shape:
 *   1. bump CURRENT_SCHEMA_VERSION in types.ts,
 *   2. add a step `[N]: (doc) => …` below that turns a vN doc into a vN+1 doc,
 *   3. add a test in migrations.test.ts.
 * Documents are upgraded lazily on read; `npm run migrate` (or Settings → Migrate)
 * rewrites everything in storage at the current version.
 */
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_SETTINGS,
  SLOTS,
  type LogEntry,
  type Resort,
  type Settings,
  type User,
} from "./types";

type Doc = Record<string, unknown>;
type Step = (doc: Doc) => Doc;

/** v0: anything written before schemaVersion existed (e.g. hand-imported JSON). */
const entrySteps: Record<number, Step> = {
  0: (d) => {
    const clothing = (d.clothing ?? {}) as Record<string, unknown>;
    const fixed: Record<string, unknown> = {};
    for (const s of SLOTS) {
      const v = clothing[s];
      // v0 allowed a plain string per slot.
      if (typeof v === "string") fixed[s] = v.trim() ? [{ item: v.trim(), warmth: "medium" }] : [];
      else if (Array.isArray(v)) fixed[s] = v;
      else fixed[s] = [];
    }
    return {
      ...d,
      activity: d.activity ?? "piste",
      window: d.window ?? { ...DEFAULT_SETTINGS.defaultWindow },
      clothing: fixed,
      eyewear: d.eyewear ?? "goggles",
      phaseNotes: d.phaseNotes ?? {},
      weather: d.weather ?? { status: "pending" },
      warmthScore: typeof d.warmthScore === "number" ? d.warmthScore : 0,
      schemaVersion: 1,
    };
  },
  // v2: accounts. Entries gain an owner; legacy ones stay unassigned until claimed.
  1: (d) => ({ ...d, userId: typeof d.userId === "string" ? d.userId : "", schemaVersion: 2 }),
};

const resortSteps: Record<number, Step> = {
  0: (d) => ({ ...d, elevationM: d.elevationM ?? d.elevation ?? 0, schemaVersion: 1 }),
  1: (d) => ({ ...d, schemaVersion: 2 }),
};

const settingsSteps: Record<number, Step> = {
  0: (d) => ({
    ...DEFAULT_SETTINGS,
    ...d,
    slotPoints: { ...DEFAULT_SETTINGS.slotPoints, ...((d.slotPoints as object) ?? {}) },
    warmthMultiplier: {
      ...DEFAULT_SETTINGS.warmthMultiplier,
      ...((d.warmthMultiplier as object) ?? {}),
    },
    schemaVersion: 1,
  }),
  1: (d) => ({ ...d, schemaVersion: 2 }),
};

const userSteps: Record<number, Step> = {
  // Users were introduced in v2; tolerate hand-written docs without a version.
  0: (d) => ({ ...d, sessionEpoch: typeof d.sessionEpoch === "number" ? d.sessionEpoch : 0, schemaVersion: 2 }),
  1: (d) => ({ ...d, sessionEpoch: typeof d.sessionEpoch === "number" ? d.sessionEpoch : 0, schemaVersion: 2 }),
};

function run(doc: Doc, steps: Record<number, Step>): { doc: Doc; changed: boolean } {
  let v = typeof doc.schemaVersion === "number" ? doc.schemaVersion : 0;
  if (v > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Document has schemaVersion ${v}, newer than this app (${CURRENT_SCHEMA_VERSION}). Deploy the latest version.`,
    );
  }
  let out = doc;
  while (v < CURRENT_SCHEMA_VERSION) {
    const step = steps[v];
    if (!step) throw new Error(`No migration from schemaVersion ${v}`);
    out = step(out);
    v = out.schemaVersion as number;
  }
  return { doc: out, changed: out !== doc };
}

export const migrateEntry = (d: Doc) => {
  const r = run(d, entrySteps);
  return { entry: r.doc as unknown as LogEntry, changed: r.changed };
};
export const migrateResort = (d: Doc) => {
  const r = run(d, resortSteps);
  return { resort: r.doc as unknown as Resort, changed: r.changed };
};
export const migrateUser = (d: Doc) => {
  const r = run(d, userSteps);
  return { user: r.doc as unknown as User, changed: r.changed };
};
export const migrateSettings = (d: Doc) => {
  const r = run(d, settingsSteps);
  return { settings: r.doc as unknown as Settings, changed: r.changed };
};
