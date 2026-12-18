"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/server";
import { SESSION_COOKIE, createSessionToken, passcodeMatches, sessionSecret } from "@/lib/auth/session";
import { StorageError } from "@/lib/db/kv";
import {
  deleteEntry,
  getEntry,
  getResort,
  getSettings,
  migrateAll,
  newId,
  putEntry,
  saveResort,
  saveSettings,
} from "@/lib/db/repo";
import { todayIn } from "@/lib/dates";
import {
  entryInputSchema,
  formatZodError,
  resortInputSchema,
  settingsInputSchema,
} from "@/lib/schemas";
import { CURRENT_SCHEMA_VERSION, type LogEntry, type SkiWindow, type WeatherCapture } from "@/lib/types";
import { warmthScore } from "@/lib/warmth";
import { fetchDayWeather } from "@/lib/weather/openMeteo";
import { summarizeWeather } from "@/lib/weather/summarize";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof StorageError) return { ok: false, error: e.message };
  if (e instanceof Error && e.name === "UnauthorizedError") return { ok: false, error: "Your session expired — sign in again." };
  console.error(e);
  return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
}

// ---------- auth ----------

export async function loginAction(_prev: { error?: string } | null, form: FormData): Promise<{ error?: string }> {
  const expected = process.env.APP_PASSCODE;
  if (!expected) return { error: "APP_PASSCODE is not configured on the server." };
  const input = String(form.get("passcode") ?? "");
  if (!(await passcodeMatches(input, expected))) {
    await new Promise((r) => setTimeout(r, 600));
    return { error: "Wrong passcode." };
  }
  const { token, expires } = await createSessionToken(sessionSecret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
  const next = String(form.get("next") ?? "/");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logoutAction() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

// ---------- weather ----------

export async function previewWeatherAction(
  resortId: string,
  date: string,
  window: SkiWindow,
): Promise<ActionResult<{ weather: WeatherCapture }>> {
  try {
    await requireAuth();
    const resort = await getResort(resortId);
    if (!resort) return { ok: false, error: "Unknown resort" };
    return { ok: true, weather: await fetchDayWeather(resort, date, window, { today: todayIn() }) };
  } catch (e) {
    return fail(e);
  }
}

// ---------- entries ----------

export async function saveEntryAction(id: string | null, raw: unknown): Promise<ActionResult<{ id: string; weatherStatus: string }>> {
  try {
    await requireAuth();
    const parsed = entryInputSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };
    const input = parsed.data;
    const [resort, settings, existing] = await Promise.all([
      getResort(input.resortId),
      getSettings(),
      id ? getEntry(id) : Promise.resolve(null),
    ]);
    if (!resort) return { ok: false, error: "That resort no longer exists" };
    if (id && !existing) return { ok: false, error: "Entry not found" };

    const snapshot = { name: resort.name, latitude: resort.latitude, longitude: resort.longitude, elevationM: resort.elevationM };
    let weather: WeatherCapture;
    const sameDay =
      existing?.weather.status === "ok" &&
      existing.weather.hourly &&
      existing.date === input.date &&
      existing.resortId === input.resortId &&
      existing.resort.elevationM === resort.elevationM;
    if (sameDay) {
      // Re-use stored raw data; just re-summarise if the window changed.
      weather = { ...existing.weather, summary: summarizeWeather(existing.weather.hourly!, input.window) };
    } else {
      weather = await fetchDayWeather(snapshot, input.date, input.window, { today: todayIn() });
    }

    const now = new Date().toISOString();
    const entry: LogEntry = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      id: existing?.id ?? newId(),
      date: input.date,
      activity: input.activity,
      resortId: input.resortId,
      resort: snapshot,
      window: input.window,
      weather,
      clothing: input.clothing,
      eyewear: input.eyewear,
      comfort: input.comfort,
      phaseNotes: input.phaseNotes,
      wouldChange: input.wouldChange,
      touring: input.activity === "touring" ? input.touring : undefined,
      warmthScore: warmthScore(input.clothing, settings),
      isDemo: existing?.isDemo,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await putEntry(entry);
    revalidatePath("/", "layout");
    return { ok: true, id: entry.id, weatherStatus: weather.status };
  } catch (e) {
    return fail(e);
  }
}

export async function retryWeatherAction(id: string): Promise<ActionResult<{ status: string; error?: string }>> {
  try {
    await requireAuth();
    const entry = await getEntry(id);
    if (!entry) return { ok: false, error: "Entry not found" };
    const resort = (await getResort(entry.resortId)) ?? entry.resort;
    const snapshot = { name: resort.name, latitude: resort.latitude, longitude: resort.longitude, elevationM: resort.elevationM };
    const weather = await fetchDayWeather(snapshot, entry.date, entry.window, { today: todayIn() });
    if (weather.status === "ok" || entry.weather.status !== "ok") {
      await putEntry({ ...entry, resort: snapshot, weather, updatedAt: new Date().toISOString() });
    }
    revalidatePath("/", "layout");
    return { ok: true, status: weather.status, error: weather.error };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteEntryAction(id: string): Promise<ActionResult> {
  try {
    await requireAuth();
    await deleteEntry(id);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- resorts & settings ----------

export async function saveResortAction(id: string | null, raw: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAuth();
    const parsed = resortInputSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };
    const r = await saveResort(parsed.data, id ?? undefined);
    revalidatePath("/", "layout");
    return { ok: true, id: r.id };
  } catch (e) {
    return fail(e);
  }
}

export async function saveSettingsAction(raw: unknown): Promise<ActionResult<{ rescored: number }>> {
  try {
    await requireAuth();
    const parsed = settingsInputSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };
    const { rescored } = await saveSettings(parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, rescored };
  } catch (e) {
    return fail(e);
  }
}

export async function migrateAllAction(): Promise<ActionResult<{ entries: number; resorts: number; settings: boolean }>> {
  try {
    await requireAuth();
    const r = await migrateAll();
    revalidatePath("/", "layout");
    return { ok: true, ...r };
  } catch (e) {
    return fail(e);
  }
}
