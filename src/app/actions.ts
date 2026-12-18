"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { endSession, requireUser, startSession } from "@/lib/auth/server";
import { secretMatches } from "@/lib/auth/session";
import { StorageError } from "@/lib/db/kv";
import {
  EmailTakenError,
  clearLoginFailures,
  countLoginFailure,
  createUser,
  deleteEntry,
  getEntry,
  getResort,
  getSettings,
  getUser,
  getUserByEmail,
  loginFailures,
  migrateAll,
  newId,
  putEntry,
  saveResort,
  saveSettings,
  setPassword,
} from "@/lib/db/repo";
import { todayIn } from "@/lib/dates";
import {
  changePasswordSchema,
  entryInputSchema,
  formatZodError,
  loginSchema,
  resortInputSchema,
  settingsInputSchema,
  signupSchema,
} from "@/lib/schemas";
import { CURRENT_SCHEMA_VERSION, type LogEntry, type SkiWindow, type WeatherCapture } from "@/lib/types";
import { warmthScore } from "@/lib/warmth";
import { fetchDayWeather } from "@/lib/weather/openMeteo";
import { summarizeWeather } from "@/lib/weather/summarize";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };
/** `values` echoes non-secret fields so a failed submit doesn't clear the form. */
export type FormState = { error?: string; ok?: string; values?: Record<string, string> } | null;

function fail(e: unknown): { ok: false; error: string } {
  if (e instanceof StorageError) return { ok: false, error: e.message };
  if (e instanceof Error && e.name === "UnauthorizedError") return { ok: false, error: "Your session expired — sign in again." };
  console.error(e);
  return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
}

const safeNext = (n: FormDataEntryValue | null) => {
  const s = String(n ?? "/log");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/log";
};

const MAX_LOGIN_FAILURES = 8;

// ---------- accounts ----------

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: String(form.get("email") ?? "") };
  const r = await login(form);
  return r && { ...r, values };
}

async function login(form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: formatZodError(parsed.error) };
  const { email, password } = parsed.data;
  try {
    if ((await loginFailures(email)) >= MAX_LOGIN_FAILURES) {
      return { error: "Too many attempts. Wait 15 minutes and try again." };
    }
    const user = await getUserByEmail(email);
    // Hash even for unknown emails so timing doesn't reveal which accounts exist.
    const ok = user ? await verifyPassword(password, user.passwordHash) : (await hashPassword(password), false);
    if (!user || !ok) {
      await countLoginFailure(email);
      return { error: "Wrong email or password." };
    }
    await clearLoginFailures(email);
    await startSession(user.id, user.sessionEpoch);
  } catch (e) {
    return { error: fail(e).error };
  }
  redirect(safeNext(form.get("next")));
}

export async function signupAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { name: String(form.get("name") ?? ""), email: String(form.get("email") ?? ""), invite: String(form.get("invite") ?? "") };
  const r = await signup(form);
  return r && { ...r, values };
}

async function signup(form: FormData): Promise<FormState> {
  const expected = process.env.INVITE_CODE;
  if (!expected) return { error: "Sign-up is closed (no INVITE_CODE is set on the server)." };
  const parsed = signupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: formatZodError(parsed.error) };
  const { email, name, password, invite } = parsed.data;
  try {
    if (!(await secretMatches(invite, expected))) {
      await new Promise((r) => setTimeout(r, 600));
      return { error: "That invite code isn't right." };
    }
    const user = await createUser({ email, name, passwordHash: await hashPassword(password) });
    await startSession(user.id, user.sessionEpoch);
  } catch (e) {
    if (e instanceof EmailTakenError) return { error: "An account with that email already exists — sign in instead." };
    return { error: fail(e).error };
  }
  redirect("/log");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}

export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    const parsed = changePasswordSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { error: formatZodError(parsed.error) };
    const user = await getUser(me.id);
    if (!user || !(await verifyPassword(parsed.data.current, user.passwordHash))) {
      return { error: "Your current password isn't right." };
    }
    const updated = await setPassword(user.id, await hashPassword(parsed.data.password));
    // Other devices are signed out; keep this one signed in.
    await startSession(updated.id, updated.sessionEpoch);
    return { ok: "Password changed. Other devices have been signed out." };
  } catch (e) {
    return { error: fail(e).error };
  }
}

// ---------- weather ----------

export async function previewWeatherAction(
  resortId: string,
  date: string,
  window: SkiWindow,
): Promise<ActionResult<{ weather: WeatherCapture }>> {
  try {
    await requireUser();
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
    const me = await requireUser();
    const parsed = entryInputSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };
    const input = parsed.data;
    const [resort, settings, existing] = await Promise.all([
      getResort(input.resortId),
      getSettings(me.id),
      id ? getEntry(me.id, id) : Promise.resolve(null),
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
      userId: me.id,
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
    const me = await requireUser();
    const entry = await getEntry(me.id, id);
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
    const me = await requireUser();
    if (!(await deleteEntry(me.id, id))) return { ok: false, error: "Entry not found" };
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- resorts & settings ----------

export async function saveResortAction(id: string | null, raw: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    await requireUser();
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
    const me = await requireUser();
    const parsed = settingsInputSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };
    const { rescored } = await saveSettings(me.id, parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, rescored };
  } catch (e) {
    return fail(e);
  }
}

export async function migrateAllAction(): Promise<ActionResult<{ entries: number; resorts: number; settings: number; users: number }>> {
  try {
    await requireUser();
    const r = await migrateAll();
    revalidatePath("/", "layout");
    return { ok: true, ...r };
  } catch (e) {
    return fail(e);
  }
}
