import { describe, expect, it } from "vitest";
import { migrateEntry, migrateSettings } from "../migrations";
import { entryInputSchema } from "../schemas";
import { CURRENT_SCHEMA_VERSION, DEFAULT_SETTINGS, emptyClothing } from "../types";
import { warmthScore } from "../warmth";
import { itemHistory } from "../history";
import { demoEntries } from "../demo";

describe("warmthScore", () => {
  it("sums slot points × warmth multiplier and ignores blank items", () => {
    const c = {
      ...emptyClothing(),
      base: [{ item: "merino", warmth: "medium" as const }],
      insulation: [{ item: "down", warmth: "heavy" as const }],
      mid: [{ item: "  ", warmth: "heavy" as const }],
    };
    expect(warmthScore(c, DEFAULT_SETTINGS)).toBe(2 + 3 * 1.5);
  });
});

describe("migrations", () => {
  it("upgrades a v0 entry to an unowned current entry", () => {
    const { entry, changed } = migrateEntry({ id: "a", date: "2025-01-01", clothing: { base: "merino" }, comfort: "just_right" });
    expect(changed).toBe(true);
    expect(entry.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(entry.activity).toBe("piste");
    expect(entry.clothing.base).toEqual([{ item: "merino", warmth: "medium" }]);
    expect(entry.clothing.mid).toEqual([]);
    expect(entry.weather.status).toBe("pending");
    expect(entry.userId).toBe("");
  });
  it("keeps the owner when upgrading v1 entries that already have one", () => {
    expect(migrateEntry({ schemaVersion: 1, id: "a", userId: "u1" }).entry.userId).toBe("u1");
  });
  it("leaves current docs untouched", () => {
    const doc = { schemaVersion: CURRENT_SCHEMA_VERSION, id: "x" };
    expect(migrateEntry(doc).changed).toBe(false);
  });
  it("refuses docs from the future", () => {
    expect(() => migrateEntry({ schemaVersion: 999 })).toThrow(/newer/);
  });
  it("fills missing settings with defaults", () => {
    const { settings } = migrateSettings({ slotPoints: { base: 5 } });
    expect(settings.slotPoints.base).toBe(5);
    expect(settings.slotPoints.mid).toBe(DEFAULT_SETTINGS.slotPoints.mid);
    expect(settings.learnThreshold).toBe(15);
  });
});

describe("entryInputSchema", () => {
  const valid = {
    date: "2026-01-10", activity: "piste", resortId: "r", window: { startHour: 9, endHour: 16 },
    clothing: { base: [{ item: "merino", warmth: "medium" }, { item: "", warmth: "light" }] },
    comfort: "just_right",
  };
  it("accepts a minimal entry and drops blank rows", () => {
    const r = entryInputSchema.parse(valid);
    expect(r.clothing.base).toHaveLength(1);
    expect(r.clothing.gloves).toEqual([]);
  });
  it("rejects bad windows, dates and missing comfort", () => {
    expect(entryInputSchema.safeParse({ ...valid, window: { startHour: 16, endHour: 9 } }).success).toBe(false);
    expect(entryInputSchema.safeParse({ ...valid, date: "2026-13-45" }).success).toBe(false);
    expect(entryInputSchema.safeParse({ ...valid, comfort: undefined }).success).toBe(false);
    expect(entryInputSchema.safeParse({ ...valid, activity: "sledging" }).success).toBe(false);
  });
});

describe("itemHistory", () => {
  it("ranks items by use per slot", () => {
    const entries = demoEntries([{ id: "r", name: "R", latitude: 0, longitude: 0, elevationM: 2000 }], 10, 5);
    const h = itemHistory(entries);
    expect(h.base[0].item).toBe("Merino 200 long-sleeve");
    expect(h.base[0].count).toBe(10);
  });
});

import { createSessionToken, secretMatches, verifySessionToken } from "../auth/session";
import { hashPassword, verifyPassword } from "../auth/password";

describe("session tokens", () => {
  it("round-trips user and epoch, and rejects tampering, wrong secrets and expiry", async () => {
    const { token } = await createSessionToken("s3cret", "abc123", 4, 1_000);
    expect(await verifySessionToken(token, "s3cret", 2_000)).toEqual({ userId: "abc123", epoch: 4, expires: 1_000 + 90 * 86_400_000 });
    expect(await verifySessionToken(token, "other", 2_000)).toBeNull();
    expect(await verifySessionToken(token.replace("abc123", "abc124"), "s3cret", 2_000)).toBeNull();
    expect(await verifySessionToken(token.replace(".4.", ".5."), "s3cret", 2_000)).toBeNull();
    expect(await verifySessionToken(token, "s3cret", 1_000 + 91 * 86_400_000)).toBeNull();
    expect(await verifySessionToken(undefined, "s3cret")).toBeNull();
    expect(await verifySessionToken(token, null)).toBeNull();
  });
  it("compares secrets", async () => {
    expect(await secretMatches("powder", "powder")).toBe(true);
    expect(await secretMatches("powde", "powder")).toBe(false);
  });
});

describe("passwords", () => {
  it("hashes with a salt and verifies", async () => {
    const a = await hashPassword("correct horse");
    const b = await hashPassword("correct horse");
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse", a)).toBe(true);
    expect(await verifyPassword("wrong horse", a)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});

import { entriesToCsv } from "../export";

describe("CSV export", () => {
  it("writes a header plus one escaped row per entry", () => {
    const [e] = demoEntries([{ id: "r", name: "Parsenn, Klosters", latitude: 0, longitude: 0, elevationM: 2300 }], 1, 9);
    const csv = entriesToCsv([{ ...e, wouldChange: 'said "warmer"\nnext', phaseNotes: { start: "=cmd" } }]);
    const lines = csv.split("\r\n");
    expect(lines[0].startsWith("id,date,activity,resort")).toBe(true);
    expect(csv).toContain('"Parsenn, Klosters"');
    expect(csv).toContain('"said ""warmer""\nnext"');
    expect(csv).toContain("'=cmd");
  });
});
