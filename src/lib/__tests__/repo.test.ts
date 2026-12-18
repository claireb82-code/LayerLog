import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// Point the store at a throwaway file before the repository is used.
process.env.LAYERLOG_FILE_STORE = path.join(mkdtempSync(path.join(tmpdir(), "layerlog-")), "db.json");

import {
  EmailTakenError,
  KEYS,
  claimLegacyData,
  countLoginFailure,
  createUser,
  deleteEntry,
  getEntry,
  getSettings,
  getUserByEmail,
  listEntries,
  listResorts,
  putEntry,
  saveSettings,
  setPassword,
} from "../db/repo";
import { getKV } from "../db/kv";
import { demoEntries } from "../demo";
import { DEFAULT_SETTINGS } from "../types";

let alice: string;
let bob: string;

beforeAll(async () => {
  alice = (await createUser({ email: "Alice@Example.com", passwordHash: "x" })).id;
  bob = (await createUser({ email: "bob@example.com", passwordHash: "x" })).id;
});

describe("users", () => {
  it("finds users by case-insensitive email and rejects duplicates", async () => {
    expect((await getUserByEmail("alice@example.COM"))?.id).toBe(alice);
    await expect(createUser({ email: " ALICE@example.com ", passwordHash: "y" })).rejects.toBeInstanceOf(EmailTakenError);
  });
  it("bumps the session epoch on password change", async () => {
    const before = (await getUserByEmail("bob@example.com"))!.sessionEpoch;
    const after = await setPassword(bob, "new-hash");
    expect(after.sessionEpoch).toBe(before + 1);
    expect(after.passwordHash).toBe("new-hash");
  });
  it("counts login failures", async () => {
    expect(await countLoginFailure("x@example.com")).toBe(1);
    expect(await countLoginFailure("X@example.com")).toBe(2);
  });
});

describe("per-user data", () => {
  it("keeps entries separate and refuses cross-user access", async () => {
    const resorts = await listResorts();
    const [a1, a2] = demoEntries(resorts, 2, 1, DEFAULT_SETTINGS, "2026-02-01", alice);
    const [b1] = demoEntries(resorts, 1, 2, DEFAULT_SETTINGS, "2026-02-01", bob);
    for (const e of [a1, a2, b1]) await putEntry(e);

    expect((await listEntries(alice)).map((e) => e.id).sort()).toEqual([a1.id, a2.id].sort());
    expect((await listEntries(bob)).map((e) => e.id)).toEqual([b1.id]);
    expect(await getEntry(bob, a1.id)).toBeNull();
    expect(await deleteEntry(bob, a1.id)).toBe(false);
    await expect(putEntry({ ...a1, userId: bob })).rejects.toThrow(/another user/);
    expect(await deleteEntry(alice, a1.id)).toBe(true);
    expect((await listEntries(alice)).map((e) => e.id)).toEqual([a2.id]);
  });

  it("keeps settings separate", async () => {
    await saveSettings(alice, { ...DEFAULT_SETTINGS, learnThreshold: 5 });
    expect((await getSettings(alice)).learnThreshold).toBe(5);
    expect((await getSettings(bob)).learnThreshold).toBe(DEFAULT_SETTINGS.learnThreshold);
  });

  it("shares resorts", async () => {
    expect((await listResorts()).map((r) => r.id)).toContain("klosters-parsenn");
  });
});

describe("claiming pre-accounts data", () => {
  it("moves legacy entries and settings to a user", async () => {
    const kv = getKV();
    const [legacy] = demoEntries(await listResorts(), 1, 9, DEFAULT_SETTINGS, "2026-02-01", "");
    const v1 = { ...legacy, schemaVersion: 1 } as Record<string, unknown>;
    delete v1.userId;
    await kv.set(KEYS.entry(legacy.id), JSON.stringify(v1));
    await kv.zadd(KEYS.legacyEntriesByDate, 20260101, legacy.id);
    await kv.set(KEYS.legacySettings, JSON.stringify({ ...DEFAULT_SETTINGS, schemaVersion: 1, learnThreshold: 9 }));

    const carol = (await createUser({ email: "carol@example.com", passwordHash: "x" })).id;
    expect(await claimLegacyData(carol)).toEqual({ entries: 1, settings: true });
    expect((await listEntries(carol)).map((e) => e.id)).toEqual([legacy.id]);
    expect((await getSettings(carol)).learnThreshold).toBe(9);
    expect(await kv.zrevrangeAll(KEYS.legacyEntriesByDate)).toEqual([]);
  });
});
