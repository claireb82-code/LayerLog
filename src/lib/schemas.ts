import { z } from "zod";
import { ACTIVITIES, COMFORTS, EYEWEAR, SLOTS, WARMTHS, type Slot } from "./types";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((s) => !Number.isNaN(Date.parse(s + "T00:00:00Z")), "Not a real date");

const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((s) => (s ? s : undefined));

const optNumber = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(min).max(max).optional(),
  );

export const windowSchema = z
  .object({
    startHour: z.coerce.number().int().min(0).max(23),
    endHour: z.coerce.number().int().min(1).max(24),
  })
  .refine((w) => w.endHour > w.startHour, "Ski window must end after it starts");

const itemSchema = z.object({
  item: z.string().trim().max(120),
  warmth: z.enum(WARMTHS).default("medium"),
});

const clothingSchema = z
  .object(
    Object.fromEntries(SLOTS.map((s) => [s, z.array(itemSchema).max(6).default([])])) as Record<
      Slot,
      z.ZodDefault<z.ZodArray<typeof itemSchema>>
    >,
  )
  .transform((c) => {
    // Drop blank rows the form may submit.
    const out = {} as Record<Slot, z.infer<typeof itemSchema>[]>;
    for (const s of SLOTS) out[s] = c[s].filter((i) => i.item.length > 0);
    return out;
  });

/** What the log form submits. Weather is handled separately by the server. */
export const entryInputSchema = z.object({
  date: isoDate,
  activity: z.enum(ACTIVITIES),
  resortId: z.string().min(1, "Pick a resort"),
  window: windowSchema,
  clothing: clothingSchema,
  eyewear: z.enum(EYEWEAR).default("goggles"),
  comfort: z.enum(COMFORTS, { message: "Rate how it felt" }),
  phaseNotes: z
    .object({
      start: optText(500),
      midday: optText(500),
      descent: optText(500),
      liftQueues: optText(500),
      uphill: optText(500),
    })
    .prefault({}),
  wouldChange: optText(1000),
  touring: z
    .object({
      maxElevationM: optNumber(0, 9000),
      ascentMinutes: optNumber(0, 24 * 60),
      changedLayers: z.boolean().optional(),
    })
    .optional(),
});
export type EntryInput = z.infer<typeof entryInputSchema>;

export const resortInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  elevationM: z.coerce.number().int().min(0).max(9000),
  notes: optText(500),
});
export type ResortInput = z.infer<typeof resortInputSchema>;

export const settingsInputSchema = z.object({
  slotPoints: z.object(
    Object.fromEntries(SLOTS.map((s) => [s, z.coerce.number().min(0).max(20)])) as Record<
      Slot,
      z.ZodCoercedNumber
    >,
  ),
  warmthMultiplier: z.object({
    light: z.coerce.number().min(0).max(5),
    medium: z.coerce.number().min(0).max(5),
    heavy: z.coerce.number().min(0).max(5),
  }),
  comfortStepPoints: z.coerce.number().min(0).max(20),
  defaultWindow: windowSchema,
  learnThreshold: z.coerce.number().int().min(3).max(200),
});
export type SettingsInput = z.infer<typeof settingsInputSchema>;

export function formatZodError(err: z.ZodError): string {
  return err.issues
    .map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
    .join("; ");
}

const email = z.string().trim().toLowerCase().email("Enter a valid email").max(200);
const password = z.string().min(8, "Use at least 8 characters").max(200);

export const loginSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(200) });

export const signupSchema = z
  .object({
    name: z.string().trim().max(60).optional(),
    email,
    password,
    confirm: z.string(),
    invite: z.string().trim().min(1, "Enter the invite code"),
  })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Enter your current password"), password, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { message: "Passwords don't match", path: ["confirm"] });
